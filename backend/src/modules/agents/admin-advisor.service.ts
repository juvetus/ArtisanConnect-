import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThan, Repository } from 'typeorm';
import { ArtisanProspect } from '../../entities/artisan-prospect.entity.js';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyInterest } from '../../entities/company-interest.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { matchCompanyOpportunity } from '../opportunities/company-prospects.service.js';
import { OPPORTUNITY_TRADES } from '../opportunities/opportunity-policy.js';
import { classifyProspectingReply } from '../whatsapp/prospecting-whatsapp.service.js';
import { suggestProspectTrades } from './prospecting-agent.service.js';
import { ProspectingGmailService } from './prospecting-gmail.service.js';

export type AdvisorTopic = 'priorities' | 'matches' | 'followups' | 'whatsapp' | 'email';
type Advice = { id: string; title: string; evidence: string[]; action: string; href: string };
const LIMIT = 200;
const OUTPUT_LIMIT = 40;
const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export function advisorTopic(question: unknown): AdvisorTopic {
  if (typeof question !== 'string' || !question.trim() || question.length > 300) throw new BadRequestException('Question requise (300 caractères maximum)');
  const text = normalized(question).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ');
  if (/\b(pas|jamais|sauf|sans|not|never|except)\b/.test(text)) throw new BadRequestException('Question non reconnue. Utilisez une des questions proposées dans l’interface.');
  if (/\b(email|emails|mail|mails|courriel|gmail)\b/.test(text)) return 'email';
  if (/\b(whatsapp)\b/.test(text)) return 'whatsapp';
  if (/\b(interesse|interesses|interessee|interessees|interested)\b/.test(text) && /\b(suivi|attend|attendent|reponse|relance|follow|awaiting|reply)\b/.test(text)) return 'followups';
  if (/\b(opportunite|opportunites|opportunity|opportunities|marche|marches)\b/.test(text) && /\b(profil|profils|profile|profiles|artisan|artisans|entreprise|entreprises|company|companies|correspondance|correspondances)\b/.test(text)) return 'matches';
  if (/\b(priorite|priorites|prioritaire|prioritaires|priority|priorities|prioritize|contacter|contact)\b/.test(text) && /\b(prospect|prospects|artisan|artisans|entreprise|entreprises|company|companies)\b/.test(text)) return 'priorities';
  throw new BadRequestException('Question non reconnue. Utilisez une des questions proposées dans l’interface.');
}

@Injectable()
export class AdminAdvisorService {
  constructor(
    @InjectRepository(ArtisanProspect) private readonly artisans: Repository<ArtisanProspect>,
    @InjectRepository(ArtisanSourceLead) private readonly sourceArtisans: Repository<ArtisanSourceLead>,
    @InjectRepository(CompanyInterest) private readonly interests: Repository<CompanyInterest>,
    @InjectRepository(CompanyProspect) private readonly companies: Repository<CompanyProspect>,
    @InjectRepository(Opportunity) private readonly opportunities: Repository<Opportunity>,
    @InjectRepository(ProspectingWhatsAppMessage) private readonly messages: Repository<ProspectingWhatsAppMessage>,
    private readonly gmail: ProspectingGmailService,
    private readonly config: ConfigService,
  ) {}

  async answer(question: unknown) {
    const topic = advisorTopic(question);
    if (topic === 'priorities') return this.priorities();
    if (topic === 'matches') return this.matches();
    if (topic === 'email') return this.email();
    return this.whatsapp(topic === 'followups');
  }

  private async priorities() {
    const [artisans, interests, companies, sourceArtisans, unverifiedCompanies] = await Promise.all([
      this.artisans.find({ where: { status: 'pending' }, select: { id: true, name: true, trade: true, region: true, emailConsentAt: true, createdAt: true }, order: { createdAt: 'ASC', id: 'ASC' }, take: 21 }),
      this.interests.find({ where: { withdrawnAt: IsNull() }, select: { id: true, name: true, trades: true, emailConsentAt: true, whatsappConsentAt: true, createdAt: true }, order: { createdAt: 'ASC', id: 'ASC' }, take: 21 }),
      this.companies.find({ where: { status: 'verified', contactClearedAt: IsNull() }, select: { id: true, name: true, trades: true, contactEmail: true, contactPhone: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: LIMIT + 1 }),
      this.sourceArtisans.find({ where: { kind: 'artisan', contactClearedAt: IsNull() }, select: { id: true, name: true, source: true, activity: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: 21 }),
      this.companies.find({ where: { status: 'pending', contactClearedAt: IsNull() }, select: { id: true, name: true, ccimaRecordId: true, activity: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: 21 }),
    ]);
    const items: Advice[] = [
      ...artisans.slice(0, 20).map((a) => ({ id: `artisan:${a.id}`, title: a.name, evidence: [`Candidature ${a.id} en attente · ${a.trade} · ${a.region}`, `Accord e-mail déclaré : ${a.emailConsentAt.toISOString()}`], action: 'Examiner la candidature et vérifier l’accord avant tout contact.', href: '/admin/artisan-prospects' })),
      ...interests.slice(0, 20).map((c) => ({ id: `interest:${c.id}`, title: c.name, evidence: [`Demande volontaire entreprise ${c.id} · métiers : ${c.trades.join(', ')}`, `Accords déclarés : ${[c.emailConsentAt && 'e-mail', c.whatsappConsentAt && 'WhatsApp'].filter(Boolean).join(', ') || 'aucun canal'}`], action: 'Examiner la demande et les accords actuels avant tout contact.', href: '/admin/opportunities#demandes-entreprises' })),
      ...companies.slice(0, LIMIT).filter((c) => c.contactEmail || c.contactPhone).slice(0, 20).map((c) => ({ id: `company:${c.id}`, title: c.name, evidence: [`Fiche entreprise ${c.id} vérifiée · métiers : ${c.trades.join(', ') || 'non renseignés'}`, 'Coordonnées présentes ; autorisation de contact non établie par la fiche.'], action: 'Vérifier l’identité et l’autorisation avant d’envisager un contact.', href: '/admin/opportunities#prospects-entreprises' })),
      ...sourceArtisans.slice(0, 20).map((a) => ({ id: `source:${a.id}`, title: a.name, evidence: [`Fiche ${a.id} · source ${a.source.toUpperCase()} non vérifiée · activité : ${a.activity || 'non renseignée'}`], action: 'Qualifier la fiche et vérifier l’autorisation avant tout contact.', href: '/admin/artisan-prospects' })),
      ...unverifiedCompanies.slice(0, 20).map((c) => ({ id: `unverified:${c.id}`, title: c.name, evidence: [`Fiche entreprise ${c.id} en attente${c.ccimaRecordId ? ' · source CCIMA' : ''} · activité : ${c.activity || 'non renseignée'}`], action: 'Qualifier et vérifier la fiche avant tout contact.', href: '/admin/opportunities#prospects-entreprises' })),
    ];
    return { topic: 'priorities' as const, items, limitations: [
      'Priorité indicative : demandes volontaires, entreprises vérifiées avec coordonnées, puis fiches sources à vérifier. Aucun message n’est envoyé.',
      'Les données importées non vérifiées et les villages ne sont pas assimilés à des candidatures.',
      'Vérifier les refus et retraits existants : cette liste ne croise pas tous les canaux.',
      ...(artisans.length > 20 || interests.length > 20 || companies.length > LIMIT || companies.filter((c) => c.contactEmail || c.contactPhone).length > 20 || sourceArtisans.length > 20 || unverifiedCompanies.length > 20 ? ['Résultats limités : consultez les listes complètes avant de conclure.'] : []),
    ] };
  }

  private async matches() {
    const [artisans, companies, notices, sourceArtisans] = await Promise.all([
      this.artisans.find({ where: { status: 'pending' }, select: { id: true, name: true, trade: true, region: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: LIMIT + 1 }),
      this.companies.find({ where: { status: 'verified' }, select: { id: true, name: true, trades: true, location: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: LIMIT + 1 }),
      this.opportunities.find({ where: { status: 'published', deadline: MoreThan(new Date()) }, select: { id: true, title: true, trades: true, location: true, deadline: true, createdAt: true }, order: { deadline: 'ASC', id: 'ASC' }, take: LIMIT + 1 }),
      this.sourceArtisans.find({ where: { kind: 'artisan' }, select: { id: true, name: true, activity: true, source: true, createdAt: true }, order: { createdAt: 'DESC', id: 'ASC' }, take: LIMIT + 1 }),
    ]);
    const items: Advice[] = [];
    const artisanTrades = artisans.slice(0, LIMIT).map((artisan) => ({
      artisan,
      trades: [...new Set([
        ...OPPORTUNITY_TRADES.filter((trade) => normalized(trade.replaceAll('_', ' ')) === normalized(artisan.trade)),
        ...suggestProspectTrades(artisan.trade, false).map((item) => item.trade),
      ])],
    }));
    const sourceTrades = sourceArtisans.slice(0, LIMIT).map((artisan) => ({
      artisan, trades: suggestProspectTrades(artisan.activity, true).map((item) => item.trade),
    }));
    noticesLoop: for (const notice of notices.slice(0, LIMIT)) {
      for (const company of companies.slice(0, LIMIT)) {
        const match = matchCompanyOpportunity(company, notice);
        if (match) items.push({ id: `company:${company.id}:${notice.id}`, title: `${company.name} — ${notice.title}`, evidence: [`Fiche entreprise ${company.id} · avis ${notice.id}`, `Métiers communs : ${match.trades.join(', ')}`, `Échéance : ${notice.deadline?.toISOString()}`, match.sameLocation ? 'Localisation identique.' : 'Localisation non confirmée.'], action: 'Vérifier les critères de l’avis et la capacité de l’entreprise.', href: '/admin/opportunities' });
        if (items.length > OUTPUT_LIMIT) break noticesLoop;
      }
      for (const candidate of artisanTrades) {
        const { artisan } = candidate;
        const trades = candidate.trades.filter((trade) => notice.trades.includes(trade));
        if (trades.length) items.push({ id: `artisan:${artisan.id}:${notice.id}`, title: `${artisan.name} — ${notice.title}`, evidence: [`Candidature ${artisan.id} · avis ${notice.id}`, `Métier déclaré : ${artisan.trade} ; correspondance indicative : ${trades.join(', ')}`, `Échéance : ${notice.deadline?.toISOString()}`], action: 'Vérifier le métier, la localisation et les critères de l’avis.', href: '/admin/opportunities' });
        if (items.length > OUTPUT_LIMIT) break noticesLoop;
      }
      for (const candidate of sourceTrades) {
        const { artisan } = candidate;
        const trades = candidate.trades.filter((trade) => notice.trades.includes(trade));
        if (trades.length) items.push({ id: `source:${artisan.id}:${notice.id}`, title: `${artisan.name} — ${notice.title}`, evidence: [`Fiche ${artisan.id} · avis ${notice.id}`, `Source ${artisan.source.toUpperCase()} non vérifiée · activité : ${artisan.activity}`, `Métiers suggérés : ${trades.join(', ')} · échéance : ${notice.deadline?.toISOString()}`], action: 'Vérifier la fiche et les critères de l’avis ; ce n’est pas une candidature.', href: '/admin/artisan-prospects' });
        if (items.length > OUTPUT_LIMIT) break noticesLoop;
      }
    }
    return { topic: 'matches' as const, items: items.slice(0, OUTPUT_LIMIT), limitations: [
      'Rapprochement indicatif par métier uniquement ; il ne confirme ni l’éligibilité ni l’accord commercial.',
      'Seuls les avis publiés non expirés, les entreprises vérifiées, les candidatures artisan en attente et les sources artisans non vérifiées sont examinés.',
      ...(items.length > OUTPUT_LIMIT || artisans.length > LIMIT || companies.length > LIMIT || notices.length > LIMIT || sourceArtisans.length > LIMIT ? ['Résultats limités : toutes les fiches ou correspondances ne sont pas affichées.'] : []),
    ] };
  }

  private async whatsapp(followups: boolean) {
    const rows = await this.messages.find({
      where: followups ? { status: 'pending', classification: 'interested', replyStatus: 'none' } : { status: 'pending' },
      select: { id: true, senderId: true, text: true, messageType: true, classification: true, receivedAt: true, sourceLeadId: true, replyStatus: true },
      order: { receivedAt: 'ASC', id: 'ASC' }, take: OUTPUT_LIMIT + 1,
    });
    const senderIds = [...new Set(rows.map((message) => message.senderId))];
    const refusals = senderIds.length ? await this.messages.find({
      where: { senderId: In(senderIds), classification: 'declined' }, select: { senderId: true },
    }) : [];
    const refusedSenders = new Set(refusals.map((message) => message.senderId));
    const items: Advice[] = rows.filter((message) => !followups || !refusedSenders.has(message.senderId)).slice(0, OUTPUT_LIMIT).map((m) => ({
      id: `whatsapp:${m.id}`, title: `WhatsApp · ${m.senderId}`,
      evidence: [`Message ${m.id} · reçu : ${m.receivedAt.toISOString()} · indication : ${m.classification} · suivi : ${m.replyStatus}`, m.text === null ? `Message ${m.messageType} non téléchargé.` : `Extrait : ${m.text.slice(0, 200)}`, m.sourceLeadId ? `Fiche ${m.sourceLeadId} associée par un administrateur.` : 'Identité non associée.'],
      action: refusedSenders.has(m.senderId) ? 'Un refus reconnu existe pour cet expéditeur ; ne pas relancer.' : 'Examiner le message et vérifier l’identité et l’autorisation avant toute réponse.',
      href: '/admin/artisan-prospects',
    }));
    return { topic: followups ? 'followups' as const : 'whatsapp' as const, items, limitations: [
      ...(!this.config.get<string>('PROSPECTING_WHATSAPP_ENABLED') || this.config.get<string>('PROSPECTING_WHATSAPP_ENABLED') !== 'true' ? ['Réception WhatsApp désactivée : les messages entrants ne sont pas collectés.'] : []),
      'Classification par expressions limitées, à vérifier. Les refus formulés autrement peuvent ne pas être reconnus.',
      'Les réponses envoyées hors de la plateforme et les e-mails ne sont pas inclus dans cette liste.',
      'Un suivi effectué sur un autre message de la conversation peut ne pas apparaître ici.',
      ...(rows.length > OUTPUT_LIMIT ? ['Résultats limités : consultez la file complète.'] : []),
    ] };
  }

  private async email() {
    const result = await this.gmail.list();
    return { topic: 'email' as const, items: result.items.map((item) => ({
      id: `gmail:${item.id}`, title: item.subject || '(sans objet)',
      evidence: [`Expéditeur : ${item.from || 'non indiqué'}`, `Date : ${item.date || 'non indiquée'}`, `Indication locale : ${classifyProspectingReply(item.snippet)}`, `Extrait Gmail : ${item.snippet || '(aucun extrait)'}`],
      action: 'Lire la conversation dans Gmail et vérifier manuellement l’identité, la réponse et les autorisations.',
      href: `https://mail.google.com/mail/#all/${item.id}`,
    })), limitations: [
      'Lecture ponctuelle du seul libellé ArtisanConnect/Prospection ; les extraits et classifications ne prouvent ni l’intérêt ni le fait qu’il s’agisse d’une réponse.',
      'Les messages envoyés, brouillons, spams et corbeille ne sont pas affichés. Aucun e-mail n’est stocké ni envoyé par ce conseiller.',
      ...(result.truncated ? ['Résultats limités : consultez le libellé dans Gmail.'] : []),
    ] };
  }
}
