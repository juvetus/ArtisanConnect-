import { BadRequestException, ConflictException, ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { isEmail } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { ArtisanInvitation } from '../../entities/artisan-invitation.entity.js';
import { isDemoMode } from '../../demo-mode.js';
import { EmailService } from '../email/email.service.js';
import { UsersService } from '../users/users.service.js';
import { WhatsAppService } from '../whatsapp/whatsapp.service.js';

export type CreateArtisanInvitationInput = {
  name: string;
  email: string;
  phone?: string;
  whatsappOptIn?: boolean;
};

const ACTIVE_STATUSES: ArtisanInvitation['status'][] = ['sending', 'sent', 'registered'];

@Injectable()
export class ArtisanInvitationsService {
  constructor(
    @InjectRepository(ArtisanInvitation) private readonly invitations: Repository<ArtisanInvitation>,
    private readonly users: UsersService,
    private readonly email: EmailService,
    private readonly whatsapp: WhatsAppService,
    private readonly config: ConfigService,
  ) {}

  async create(input: CreateArtisanInvitationInput, createdById: string) {
    if (isDemoMode()) {
      throw new ForbiddenException('Les invitations sont désactivées en mode démonstration.');
    }

    const name = input.name?.trim();
    const email = input.email?.trim().toLowerCase();
    const whatsappOptIn = input.whatsappOptIn === true;
    const phone = whatsappOptIn ? input.phone?.trim() : undefined;
    if (!name || name.length > 120) throw new BadRequestException('Le nom doit contenir entre 1 et 120 caractères.');
    if (!email || email.length > 254 || !isEmail(email, { require_tld: true, allow_ip_domain: false })) {
      throw new BadRequestException('Adresse email invalide.');
    }
    if (whatsappOptIn && !phone) {
      throw new BadRequestException('Un numéro est requis pour une invitation WhatsApp.');
    }
    if (phone) {
      const digits = phone.replace(/\D/g, '');
      if (phone.length > 32 || digits.length < 9 || digits.length > 15) {
        throw new BadRequestException('Le numéro WhatsApp est invalide.');
      }
    }
    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Un compte existe déjà pour cette adresse email.');
    }

    const now = new Date();
    const existing = await this.invitations.findOne({
      where: { email, status: In(ACTIVE_STATUSES) },
    });
    if (existing) {
      if (existing.status !== 'registered' && existing.expiresAt <= now) {
        existing.status = 'expired';
        await this.invitations.save(existing);
      } else {
        throw new ConflictException('Une invitation active existe déjà pour cette adresse email.');
      }
    }

    const token = randomBytes(32).toString('hex');
    let invitation = this.invitations.create({
      name,
      email,
      whatsappPhone: phone ?? null,
      whatsappOptIn,
      whatsappOptInAt: whatsappOptIn ? now : null,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      status: 'sending',
      createdById,
      registeredUserId: null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      emailSentAt: null,
      whatsappSentAt: null,
      registeredAt: null,
      acceptedAt: null,
    });
    invitation = await this.invitations.save(invitation);

    const invitationUrl = this.buildInvitationUrl(token);
    const emailSent = await this.email.sendArtisanInvitation({
      to: email,
      artisanName: name,
      invitationUrl,
    });
    if (!emailSent) {
      invitation.status = 'failed';
      await this.invitations.save(invitation);
      throw new ServiceUnavailableException('L’invitation n’a pas pu être envoyée par email.');
    }

    invitation.status = 'sent';
    invitation.emailSentAt = new Date();
    await this.invitations.save(invitation);

    let whatsappSent: boolean | null = null;
    let whatsappErrorCode: string | undefined;
    if (whatsappOptIn) {
      if (this.config.get('ARTISAN_INVITATION_WHATSAPP_ENABLED', 'false') !== 'true') {
        whatsappSent = false;
        whatsappErrorCode = 'DISABLED';
      } else {
        const result = await this.whatsapp.sendNotificationDetailed(
          phone,
          name,
          'Invitation ArtisanConnect',
          'Inscrivez-vous pour présenter votre savoir-faire et recevoir des opportunités.',
          invitationUrl,
        );
        whatsappSent = result.success;
        whatsappErrorCode = result.errorCode;
        if (result.success) invitation.whatsappSentAt = new Date();
        await this.invitations.save(invitation);
      }
    }

    return {
      id: invitation.id,
      email,
      expiresAt: invitation.expiresAt,
      delivery: { email: true, whatsapp: whatsappSent, ...(whatsappErrorCode ? { whatsappErrorCode } : {}) },
    };
  }

  async preview(token: string) {
    const invitation = await this.findUsableInvitation(token);
    return {
      name: invitation.name,
      email: invitation.email,
      expiresAt: invitation.expiresAt,
    };
  }

  async validateForRegistration(token: string, email: string): Promise<string> {
    const invitation = await this.findUsableInvitation(token);
    if (invitation.email !== email.trim().toLowerCase()) {
      throw new BadRequestException('Cette invitation est liée à une autre adresse email.');
    }
    return invitation.id;
  }

  async markRegistered(invitationId: string, userId: string): Promise<void> {
    const result = await this.invitations.update(
      { id: invitationId, status: In(['sending', 'sent']) },
      { status: 'registered', registeredUserId: userId, registeredAt: new Date() },
    );
    if (!result.affected) {
      throw new ConflictException('Cette invitation a déjà été utilisée ou n’est plus valide.');
    }
  }

  async markAcceptedByUser(userId: string): Promise<void> {
    await this.invitations.update(
      { registeredUserId: userId, status: 'registered' },
      { status: 'accepted', acceptedAt: new Date() },
    );
  }

  private async findUsableInvitation(token: string): Promise<ArtisanInvitation> {
    if (!/^[a-f\d]{64}$/i.test(token ?? '')) {
      throw new BadRequestException('Invitation invalide ou expirée.');
    }
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const invitation = await this.invitations.findOne({ where: { tokenHash } });
    if (!invitation || !['sending', 'sent'].includes(invitation.status)) {
      throw new BadRequestException('Invitation invalide ou expirée.');
    }
    if (invitation.expiresAt <= new Date()) {
      invitation.status = 'expired';
      await this.invitations.save(invitation);
      throw new BadRequestException('Invitation invalide ou expirée.');
    }
    return invitation;
  }

  private buildInvitationUrl(token: string): string {
    const frontendUrl = this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    const url = new URL('/register', frontendUrl);
    url.searchParams.set('role', 'artisan');
    url.searchParams.set('invitation', token);
    return url.toString();
  }
}
