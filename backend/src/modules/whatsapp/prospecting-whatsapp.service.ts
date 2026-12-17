import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { timingSafeEqual } from 'node:crypto';
import { LessThan, Not, Repository } from 'typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { WhatsAppService, type WhatsAppWebhookHeaders } from './whatsapp.service.js';

const RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const SESSION_MS = 24 * 60 * 60 * 1000;
type Classification = ProspectingWhatsAppMessage['classification'];

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function sourceNumbers(raw: string): string[] {
  const parts = raw.split(/[;,/\n]+/).flatMap((part) => {
    const value = part.trim();
    return /^(?:\+?237)?[26]\d{8}(?:\s+(?:\+?237)?[26]\d{8})+$/.test(value) ? value.split(/\s+/) : [value];
  });
  return parts.flatMap((part) => {
    const value = part.trim();
    if (!/^(?:\+|00)?[0-9][0-9\s().-]*$/.test(value)) return [];
    const digits = value.replace(/\D/g, '');
    const international = value.startsWith('00') ? digits.slice(2)
      : value.startsWith('+') || digits.startsWith('237') ? digits
        : digits.startsWith('0') ? `237${digits.slice(1)}` : `237${digits}`;
    if (!/^[1-9]\d{8,14}$/.test(international)) return [];
    if (international.startsWith('237') && !/^237[26]\d{8}$/.test(international)) return [];
    return [international];
  });
}

export function classifyProspectingReply(text: string | null): Classification {
  const normalized = (text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(oui|oui merci|oui je suis interesse|oui je suis interessee|interesse|interessee)$/.test(normalized)) return 'interested';
  if (/^(non|non merci|stop|desinscription|ne me contactez plus|je ne suis pas interesse|je ne suis pas interessee)$/.test(normalized)) return 'declined';
  return 'other';
}

@Injectable()
export class ProspectingWhatsAppService {
  private readonly logger = new Logger(ProspectingWhatsAppService.name);

  constructor(
    @InjectRepository(ProspectingWhatsAppMessage) private readonly messages: Repository<ProspectingWhatsAppMessage>,
    @InjectRepository(ArtisanSourceLead) private readonly leads: Repository<ArtisanSourceLead>,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  enabled() {
    return this.config.get<string>('PROSPECTING_WHATSAPP_ENABLED', 'false') === 'true';
  }

  verifySubscription(mode: unknown, token: unknown, challenge: unknown) {
    const expected = this.config.get<string>('WHATSAPP_VERIFY_TOKEN')?.trim();
    if (!expected) throw new ServiceUnavailableException('WHATSAPP_VERIFY_TOKEN non configuré');
    if (mode !== 'subscribe' || typeof token !== 'string' || typeof challenge !== 'string' || !challenge || challenge.length > 200) {
      throw new ForbiddenException('Vérification WhatsApp invalide');
    }
    const supplied = Buffer.from(token);
    const secret = Buffer.from(expected);
    if (supplied.length !== secret.length || !timingSafeEqual(supplied, secret)) throw new ForbiddenException('Vérification WhatsApp invalide');
    return challenge;
  }

  async receive(body: Record<string, unknown>, headers: WhatsAppWebhookHeaders, rawBody?: Buffer) {
    this.whatsapp.verifyWebhookSignature(headers, rawBody);
    if (!this.enabled()) {
      this.logger.warn('Réception des messages de prospection désactivée ; événement non conservé.');
      return;
    }
    const phoneNumberId = this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    if (!phoneNumberId) throw new ServiceUnavailableException('WHATSAPP_PHONE_NUMBER_ID non configuré');
    if (body.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) throw new BadRequestException('Webhook WhatsApp invalide');
    const now = Date.now();
    const rows: Partial<ProspectingWhatsAppMessage>[] = [];
    for (const rawEntry of body.entry) {
      const entry = object(rawEntry);
      if (!entry || !Array.isArray(entry.changes)) throw new BadRequestException('Événement WhatsApp invalide');
      for (const rawChange of entry.changes) {
        const change = object(rawChange);
        const value = object(change?.value);
        if (!value || !Array.isArray(value.messages) || !value.messages.length) continue;
        const metadata = object(value.metadata);
        if (typeof metadata?.phone_number_id !== 'string' || !metadata.phone_number_id) throw new BadRequestException('Numéro professionnel WhatsApp absent');
        if (metadata.phone_number_id !== phoneNumberId) continue;
        for (const rawMessage of value.messages) {
          const message = object(rawMessage);
          if (!message || typeof message.id !== 'string' || !message.id || message.id.length > 255 ||
              typeof message.from !== 'string' || !message.from || message.from.length > 255 ||
              typeof message.type !== 'string' || !message.type || message.type.length > 40 ||
              typeof message.timestamp !== 'string' || !/^\d{1,12}$/.test(message.timestamp)) {
            throw new BadRequestException('Message WhatsApp invalide');
          }
          const receivedAt = new Date(Number(message.timestamp) * 1000);
          if (!Number.isFinite(receivedAt.getTime()) || receivedAt.getTime() > now + 5 * 60 * 1000) throw new BadRequestException('Date WhatsApp invalide');
          if (receivedAt.getTime() < now - RETENTION_MS) continue;
          const textBody = object(message.text)?.body;
          if (message.type === 'text' && (typeof textBody !== 'string' || textBody.length > 16384)) throw new BadRequestException('Texte WhatsApp invalide');
          const text = message.type === 'text' && typeof textBody === 'string' ? textBody : null;
          rows.push({ providerMessageId: message.id, senderId: message.from, messageType: message.type, text, receivedAt, classification: classifyProspectingReply(text) });
        }
      }
    }
    if (rows.length) await this.messages.createQueryBuilder().insert().values(rows).orIgnore().execute();
  }

  private candidates(senderId: string, leads: ArtisanSourceLead[]) {
    if (!/^[1-9]\d{8,14}$/.test(senderId)) return [];
    return leads.filter((lead) => lead.contactPhone && !lead.contactClearedAt && sourceNumbers(lead.contactPhone).includes(senderId))
      .map(({ id, name, location, kind, source }) => ({ id, name, location, kind, source }));
  }

  async list(status: 'pending' | 'closed', skip: number) {
    const [rows, count, leads] = await Promise.all([
      this.messages.find({ where: { status }, order: { createdAt: 'DESC', id: 'DESC' }, skip, take: 50 }),
      this.messages.count({ where: { status } }),
      this.leads.find({ select: { id: true, name: true, location: true, kind: true, source: true, contactPhone: true, contactClearedAt: true } }),
    ]);
    let registrationUrl: string | null = null;
    const frontendUrl = this.config.get<string>('FRONTEND_URL')?.trim();
    if (frontendUrl) {
      try {
        const parsed = new URL('/register?role=artisan', frontendUrl);
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) registrationUrl = parsed.href;
      } catch {
        registrationUrl = null;
      }
    }
    return {
      enabled: this.enabled(), count, registrationUrl,
      items: rows.map((row) => ({
        ...row,
        replyWindowOpen: row.receivedAt.getTime() <= Date.now() && Date.now() - row.receivedAt.getTime() < SESSION_MS,
        candidates: this.candidates(row.senderId, leads),
      })),
    };
  }

  async associate(id: string, leadId: string, adminId: string) {
    const message = await this.messages.findOneBy({ id });
    if (!message) throw new NotFoundException('Message introuvable');
    const lead = await this.leads.findOneBy({ id: leadId });
    if (!lead || !this.candidates(message.senderId, [lead]).length) throw new BadRequestException('Cette fiche ne correspond pas au numéro reçu');
    const result = await this.messages.update({ id, status: 'pending', replyStatus: 'none' }, { sourceLeadId: leadId, associatedById: adminId });
    if (!result.affected) throw new ConflictException('Le message a déjà été traité ou modifié');
    return { associated: true };
  }

  async close(id: string, adminId: string) {
    const result = await this.messages.update({ id, status: 'pending', replyStatus: Not('sending') }, { status: 'closed', closedById: adminId });
    if (!result.affected) throw new ConflictException('Message introuvable, déjà traité ou en cours d’envoi');
    return { closed: true };
  }

  async reply(id: string, adminId: string, input: unknown) {
    const body = object(input);
    if (!body || body.approved !== true || typeof body.text !== 'string' || !body.text.trim() || body.text.length > 4096) {
      throw new BadRequestException('Validation et texte de réponse requis (4096 caractères maximum)');
    }
    if (!this.enabled()) throw new ServiceUnavailableException('Réception WhatsApp désactivée');
    const message = await this.messages.findOneBy({ id });
    if (!message) throw new NotFoundException('Message introuvable');
    if (!message.sourceLeadId || !message.associatedById) throw new ConflictException('Associez et vérifiez la fiche avant de répondre');
    const lead = await this.leads.findOneBy({ id: message.sourceLeadId });
    if (!lead || !this.candidates(message.senderId, [lead]).length) throw new ConflictException('Coordonnées de la fiche supprimées ou modifiées');
    if (message.receivedAt.getTime() > Date.now() || Date.now() - message.receivedAt.getTime() >= SESSION_MS) {
      throw new ConflictException('La fenêtre de réponse WhatsApp de 24 heures est expirée ou invalide');
    }
    if (await this.messages.existsBy({ senderId: message.senderId, classification: 'declined' })) {
      throw new ConflictException('Ce contact a refusé la sollicitation ; aucun message ne sera envoyé');
    }
    this.whatsapp.assertProspectingReplyConfigured();
    const text = body.text.trim();
    const claimed = await this.messages.update(
      { id, status: 'pending', replyStatus: 'none', sourceLeadId: message.sourceLeadId, associatedById: message.associatedById },
      { replyStatus: 'sending', replyText: text, replyApprovedById: adminId, replyApprovedAt: new Date() },
    );
    if (!claimed.affected) throw new ConflictException('Réponse déjà envoyée ou en cours de traitement');
    try {
      const providerId = await this.whatsapp.sendProspectingReply(message.senderId, text);
      const saved = await this.messages.update({ id, replyStatus: 'sending' }, { replyStatus: 'submitted', replyProviderId: providerId });
      if (!saved.affected) throw new ConflictException('Envoi accepté mais suivi incertain. Vérifiez le fournisseur.');
      return { status: 'submitted' };
    } catch (error) {
      await this.messages.update({ id, replyStatus: 'sending' }, { replyStatus: 'uncertain' });
      throw error;
    }
  }

  @Cron('30 3 * * *', { timeZone: 'Africa/Douala' })
  async purgeExpired() {
    await this.messages.delete({ createdAt: LessThan(new Date(Date.now() - RETENTION_MS)) });
  }

  @Cron('* * * * *')
  async markInterruptedReplies() {
    await this.messages.update(
      { replyStatus: 'sending', replyApprovedAt: LessThan(new Date(Date.now() - 2 * 60 * 1000)) },
      { replyStatus: 'uncertain' },
    );
  }
}
