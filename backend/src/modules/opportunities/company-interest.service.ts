import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { isEmail } from 'class-validator';
import { DataSource, In, MoreThan } from 'typeorm';
import { CompanyInterest, CompanyInterestDelivery } from '../../entities/company-interest.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { WhatsAppService } from '../whatsapp/whatsapp.service.js';
import { EmailService } from '../email/email.service.js';
import { matchCompanyOpportunity } from './company-prospects.service.js';
import { OPPORTUNITY_TRADES, requiredText, validateTrades } from './opportunity-policy.js';

const TITLE = 'Opportunité pour votre activité';
const CONTENT = 'Une opportunité peut correspondre à votre activité. Consultez ArtisanConnect pour les modalités. Pour ne plus recevoir de messages, contactez notre équipe.';

@Injectable()
export class CompanyInterestService {
  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsAppService,
    private readonly email: EmailService,
  ) {}

  trades() {
    return [...OPPORTUNITY_TRADES];
  }

  async submit(input: Record<string, unknown>) {
    const name = requiredText(input.name, 'Nom de l’entreprise', 200);
    const activity = requiredText(input.activity, 'Activité', 2000);
    const location = requiredText(input.location, 'Localisation', 200);
    const trades = validateTrades(input.trades);
    if (!trades.length) throw new BadRequestException('Au moins un métier est requis');
    const whatsappConsent = input.whatsappConsent === true;
    const emailConsent = input.emailConsent === true;
    if (!whatsappConsent && !emailConsent) throw new BadRequestException('Choisissez au moins un canal de contact');
    let phone: string | null = null;
    let email: string | null = null;
    if (whatsappConsent) {
      const rawPhone = requiredText(input.phone, 'Numéro WhatsApp', 32);
      if (!/^\+[\d\s()-]+$/.test(rawPhone)) throw new BadRequestException('Numéro international invalide');
      phone = `+${rawPhone.replace(/\D/g, '')}`;
      if (!/^\+[1-9]\d{8,14}$/.test(phone)) throw new BadRequestException('Numéro international invalide');
    }
    if (emailConsent) {
      email = requiredText(input.email, 'Adresse email', 254).toLowerCase();
      if (!isEmail(email, { require_tld: true, allow_ip_domain: false })) throw new BadRequestException('Adresse email invalide');
    }
    const sourceProposalId = requiredText(input.sourceProposalId, 'Lien de recrutement', 36);
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(sourceProposalId)) {
      throw new BadRequestException('Lien de recrutement invalide');
    }
    const source = await this.db.getRepository(ExternalGroupProposal).findOneBy({ id: sourceProposalId });
    if (!source || source.status !== 'request_sent') throw new BadRequestException('Ce lien de recrutement n’est pas actif');
    const token = randomBytes(32).toString('hex');
    const repo = this.db.getRepository(CompanyInterest);
    try {
      const saved = await repo.save(repo.create({
        name, activity, location, trades, phone, email, sourceProposalId,
        whatsappConsentAt: whatsappConsent ? new Date() : null, emailConsentAt: emailConsent ? new Date() : null, consentVersion: 'company-contact-v1',
        withdrawnAt: null, withdrawnById: null, withdrawalTokenHash: this.hash(token),
      }));
      return { id: saved.id, withdrawalToken: token };
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        throw new ConflictException('Une demande active existe déjà pour ce contact');
      }
      throw error;
    }
  }

  async withdraw(token: unknown) {
    if (typeof token !== 'string' || !/^[a-f\d]{64}$/i.test(token)) throw new BadRequestException('Lien de retrait invalide');
    const repo = this.db.getRepository(CompanyInterest);
    const result = await repo.createQueryBuilder().update()
      .set({ withdrawnAt: () => 'NOW()' })
      .where('"withdrawalTokenHash" = :hash AND "withdrawnAt" IS NULL', { hash: this.hash(token) })
      .execute();
    if (!result.affected) throw new NotFoundException('Lien invalide ou accord déjà retiré');
    return { withdrawn: true };
  }

  async withdrawByAdmin(id: string, adminId: string) {
    const repo = this.db.getRepository(CompanyInterest);
    const result = await repo.createQueryBuilder().update()
      .set({ withdrawnAt: () => 'NOW()', withdrawnById: adminId })
      .where('id = :id AND "withdrawnAt" IS NULL', { id })
      .execute();
    if (!result.affected) throw new NotFoundException('Demande introuvable ou accord déjà retiré');
    return { withdrawn: true };
  }

  async retentionOverview() {
    const due = await this.db.getRepository(CompanyInterest).createQueryBuilder('interest')
      .where('interest."withdrawnAt" IS NOT NULL')
      .andWhere('interest."withdrawnAt" <= NOW() - INTERVAL \'21 days\'')
      .getCount();
    return { due, automaticDeletion: false };
  }

  async list() {
    const interests = await this.db.getRepository(CompanyInterest).find({ order: { createdAt: 'DESC' }, take: 200 });
    const notices = await this.db.getRepository(Opportunity).find({
      where: { status: 'published', deadline: MoreThan(new Date()) }, order: { createdAt: 'DESC' },
    });
    const deliveries = interests.length ? await this.db.getRepository(CompanyInterestDelivery).find({
      where: { interestId: In(interests.map((interest) => interest.id)) }, order: { createdAt: 'DESC' },
    }) : [];
    const sources = new Map((interests.length ? await this.db.getRepository(ExternalGroupProposal).find({
      where: { id: In(interests.map((interest) => interest.sourceProposalId)) },
    }) : []).map((source) => [source.id, source]));
    return interests.map((interest) => ({
      ...interest,
      source: sources.has(interest.sourceProposalId) ? {
        name: sources.get(interest.sourceProposalId)?.name,
        url: sources.get(interest.sourceProposalId)?.url,
      } : null,
      matches: notices.flatMap((notice) => {
        const match = matchCompanyOpportunity(interest, notice);
        if (!match) return [];
        return [{
          id: notice.id, title: notice.title, deadline: notice.deadline,
          trades: match.trades, sameLocation: match.sameLocation,
          deliveries: deliveries.filter((delivery) => delivery.interestId === interest.id && delivery.opportunityId === notice.id),
        }];
      }),
    }));
  }

  async send(interestId: string, opportunityId: string, adminId: string, approved: unknown, channel: unknown) {
    if (approved !== true) throw new BadRequestException('La validation administrative est requise');
    if (channel !== 'email' && channel !== 'whatsapp') throw new BadRequestException('Canal invalide');
    const flag = channel === 'email' ? 'COMPANY_INTEREST_EMAIL_ENABLED' : 'COMPANY_INTEREST_WHATSAPP_ENABLED';
    if (this.config.get(flag, 'false') !== 'true') {
      throw new ServiceUnavailableException('Ce canal de contact entreprise est désactivé');
    }
    if (channel === 'whatsapp' && !this.config.get<string>('COMPANY_INTEREST_WHATSAPP_TEMPLATE')?.trim()) {
      throw new ServiceUnavailableException('Modèle WhatsApp entreprise non configuré');
    }
    if (channel === 'email' && this.config.get('SMTP_ENABLED', 'false') !== 'true') {
      throw new ServiceUnavailableException('Email désactivé');
    }
    const base = this.config.get<string>('FRONTEND_URL');
    if (!base || !/^https:\/\//i.test(base)) throw new ServiceUnavailableException('FRONTEND_URL HTTPS requis');
    const link = `${base.replace(/\/+$/, '')}/contact?topic=partnership`;

    const delivery = await this.db.transaction(async (manager) => {
      const interest = await manager.findOne(CompanyInterest, { where: { id: interestId }, lock: { mode: 'pessimistic_write' } });
      if (!interest) throw new NotFoundException('Demande entreprise introuvable');
      if (interest.withdrawnAt) throw new ConflictException('Accord de contact retiré');
      if (channel === 'whatsapp' && (!interest.phone || !interest.whatsappConsentAt)
        || channel === 'email' && (!interest.email || !interest.emailConsentAt)) {
        throw new BadRequestException('Accord absent pour ce canal');
      }
      const notice = await manager.findOne(Opportunity, { where: { id: opportunityId }, lock: { mode: 'pessimistic_read' } });
      if (!notice || notice.status !== 'published' || !notice.deadline || notice.deadline <= new Date() || !matchCompanyOpportunity(interest, notice)) {
        throw new BadRequestException('Opportunité inactive ou sans métier commun');
      }
      if (await manager.existsBy(CompanyInterestDelivery, { interestId, opportunityId, channel })) {
        throw new ConflictException('Un envoi a déjà été tenté pour cette opportunité et ce canal');
      }
      return manager.save(CompanyInterestDelivery, {
        interestId, opportunityId, approvedById: adminId, channel, status: 'sending',
        providerMessageId: null, error: null,
      });
    });

    return this.db.transaction(async (manager) => {
      const interest = await manager.findOne(CompanyInterest, { where: { id: interestId }, lock: { mode: 'pessimistic_write' } });
      if (!interest || interest.withdrawnAt) {
        await manager.update(CompanyInterestDelivery, delivery.id, { status: 'failed', error: 'Accord retiré avant l’envoi' });
        return { status: 'failed', error: 'Accord retiré avant l’envoi' };
      }
      const notice = await manager.findOne(Opportunity, { where: { id: opportunityId }, lock: { mode: 'pessimistic_read' } });
      if (!notice || notice.status !== 'published' || !notice.deadline || notice.deadline <= new Date() || !matchCompanyOpportunity(interest, notice)) {
        await manager.update(CompanyInterestDelivery, delivery.id, { status: 'failed', error: 'Opportunité devenue indisponible' });
        return { status: 'failed', error: 'Opportunité devenue indisponible' };
      }
      const result = channel === 'whatsapp'
        ? await this.whatsapp.sendCompanyInterestNotification(interest.phone!, interest.name, TITLE, CONTENT, link)
        : { success: await this.email.send({ to: interest.email!, subject: `[ArtisanConnect] ${TITLE}`, text: `${CONTENT}\n\n${link}` }) };
      const status = result.success ? 'sent' : 'failed';
      const error = result.success ? null : 'Échec ou résultat fournisseur inconnu ; vérifier avant toute relance';
      await manager.update(CompanyInterestDelivery, delivery.id, { status, error, providerMessageId: 'messageId' in result ? result.messageId ?? null : null });
      return { status, error };
    });
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
