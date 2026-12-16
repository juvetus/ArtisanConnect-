import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isEmail } from 'class-validator';
import { In, Repository } from 'typeorm';
import { ArtisanProspect } from '../../entities/artisan-prospect.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { ArtisanInvitationsService } from '../artisan-invitations/artisan-invitations.service.js';

export type SubmitArtisanProspectInput = {
  name: string;
  email: string;
  phone?: string;
  trade: string;
  region: string;
  sourceProposalId: string;
  emailConsent: boolean;
  whatsappOptIn?: boolean;
};

const ACTIVE_STATUSES: ArtisanProspect['status'][] = ['pending', 'invited'];

@Injectable()
export class ArtisanProspectsService {
  constructor(
    @InjectRepository(ArtisanProspect) private readonly prospects: Repository<ArtisanProspect>,
    @InjectRepository(ExternalGroupProposal) private readonly groupProposals: Repository<ExternalGroupProposal>,
    private readonly invitations: ArtisanInvitationsService,
  ) {}

  async submit(input: SubmitArtisanProspectInput) {
    const name = input.name?.trim();
    const email = input.email?.trim().toLowerCase();
    const trade = input.trade?.trim();
    const region = input.region?.trim();
    const whatsappOptIn = input.whatsappOptIn === true;
    const phone = whatsappOptIn ? input.phone?.trim() : undefined;

    if (!name || name.length > 120) throw new BadRequestException('Le nom doit contenir entre 1 et 120 caractères.');
    if (!email || email.length > 254 || !isEmail(email, { require_tld: true, allow_ip_domain: false })) {
      throw new BadRequestException('Adresse email invalide.');
    }
    if (!trade || trade.length > 120) throw new BadRequestException('Le métier doit contenir entre 1 et 120 caractères.');
    if (!region || region.length > 200) throw new BadRequestException('La région doit contenir entre 1 et 200 caractères.');
    if (input.emailConsent !== true) throw new BadRequestException('Votre accord pour être recontacté par email est requis.');
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(input.sourceProposalId ?? '')) {
      throw new BadRequestException('Le lien de recrutement est invalide.');
    }
    if (whatsappOptIn && !phone) throw new BadRequestException('Un numéro est requis pour le contact WhatsApp.');
    if (phone) {
      const digits = phone.replace(/\D/g, '');
      if (phone.length > 32 || digits.length < 9 || digits.length > 15) {
        throw new BadRequestException('Le numéro WhatsApp est invalide.');
      }
    }

    const proposal = await this.groupProposals.findOne({ where: { id: input.sourceProposalId } });
    if (!proposal || proposal.status !== 'request_sent') {
      throw new BadRequestException('Ce lien de recrutement n’est plus actif.');
    }
    if (await this.prospects.findOne({ where: { email, status: In(ACTIVE_STATUSES) } })) {
      throw new ConflictException('Une candidature est déjà en cours avec cette adresse email.');
    }

    const now = new Date();
    const prospect = this.prospects.create({
      name,
      email,
      phone: phone ?? null,
      trade,
      region,
      sourceProposalId: proposal.id,
      sourceProposal: proposal,
      sourceGroupName: proposal.name,
      sourceGroupUrl: proposal.url,
      whatsappOptIn,
      whatsappOptInAt: whatsappOptIn ? now : null,
      emailConsentAt: now,
      status: 'pending',
      invitationId: null,
      reviewedBy: null,
      reviewedAt: null,
    });
    const saved = await this.prospects.save(prospect);
    return { id: saved.id, status: saved.status };
  }

  async list() {
    return this.prospects.find({ order: { createdAt: 'DESC' }, take: 200 });
  }

  async decide(id: string, adminId: string, decision: 'invite' | 'reject') {
    const prospect = await this.prospects.findOne({ where: { id } });
    if (!prospect) throw new NotFoundException('Candidature artisan introuvable.');
    if (prospect.status !== 'pending') throw new ConflictException('Cette candidature a déjà été examinée.');

    if (decision === 'reject') {
      prospect.status = 'rejected';
      prospect.reviewedBy = adminId;
      prospect.reviewedAt = new Date();
      return this.prospects.save(prospect);
    }

    const invitation = await this.invitations.create({
      name: prospect.name,
      email: prospect.email,
      phone: prospect.phone ?? undefined,
      whatsappOptIn: prospect.whatsappOptIn,
    }, adminId);
    prospect.status = 'invited';
    prospect.invitationId = invitation.id;
    prospect.reviewedBy = adminId;
    prospect.reviewedAt = new Date();
    await this.prospects.save(prospect);
    return { prospect, delivery: invitation.delivery };
  }
}
