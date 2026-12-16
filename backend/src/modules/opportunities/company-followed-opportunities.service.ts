import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../../entities/company-opportunity-follow-up.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { User } from '../../entities/user.entity.js';
import { requiredText } from './opportunity-policy.js';

type CompanyDeclarationType = 'connection' | 'application' | 'result';

@Injectable()
export class CompanyFollowedOpportunitiesService {
  constructor(private readonly db: DataSource, private readonly config: ConfigService) {}

  private assertEnabled() {
    if (this.config.get('OPPORTUNITY_DISCLOSURE_ENFORCED', 'false') !== 'true') {
      throw new ForbiddenException('Le suivi des avis par les entreprises n’est pas disponible');
    }
  }

  private async assertRepresentative(userId: string, manager: EntityManager, lock = false) {
    const user = await manager.findOne(User, {
      where: { id: userId },
      select: { id: true, role: true, isActive: true, verifiedEmail: true, verifiedPhone: true },
      ...(lock ? { lock: { mode: 'pessimistic_read' as const } } : {}),
    });
    if (!user || user.role !== 'company' || !user.isActive || (!user.verifiedEmail && !user.verifiedPhone)) {
      throw new ForbiddenException('Un compte entreprise actif avec contact vérifié est requis');
    }
  }

  private async assertAuthorized(userId: string, prospectId: string, opportunityId: string, manager: EntityManager, requireActive: boolean) {
    await this.assertRepresentative(userId, manager, true);
    const prospect = await manager.findOne(CompanyProspect, { where: { id: prospectId, status: 'verified' }, lock: { mode: 'pessimistic_read' } });
    const link = await manager.findOne(CompanyAccountLink, { where: { prospectId, userId, revokedAt: IsNull() }, lock: { mode: 'pessimistic_read' } });
    const agreement = await manager.findOne(CompanyAgreement, { where: { prospectId, revokedAt: IsNull() }, lock: { mode: 'pessimistic_read' } });
    if (!prospect || !link || !agreement) throw new ForbiddenException('Une autorisation administrative pour cette entreprise est requise');
    const disclosure = await manager.findOne(OpportunityDisclosure, {
      where: { agreementId: agreement.id, opportunityId, recipientId: userId, companyAccountLinkId: link.id, revokedAt: IsNull() },
      lock: { mode: 'pessimistic_read' },
    });
    const notice = await manager.findOne(Opportunity, {
      where: { id: opportunityId, status: 'published', ...(requireActive ? { deadline: MoreThan(new Date()) } : {}) },
      select: { id: true, deadline: true }, lock: { mode: 'pessimistic_read' },
    });
    if (!disclosure || !notice?.deadline) throw new ForbiddenException('Une autorisation administrative pour cette entreprise est requise');
  }

  async list(userId: string) {
    this.assertEnabled();
    await this.assertRepresentative(userId, this.db.manager);
    const rows = await this.db.getRepository(CompanyOpportunityFollowUp).createQueryBuilder('followUp')
      .innerJoin(CompanyProspect, 'prospect', "prospect.id = followUp.prospectId AND prospect.status = 'verified'")
      .innerJoin(CompanyAccountLink, 'link', 'link.prospectId = prospect.id AND link.userId = :userId AND link.revokedAt IS NULL', { userId })
      .innerJoin(User, 'representative', "representative.id = link.userId AND representative.role = 'company' AND representative.isActive = true AND (representative.verifiedEmail = true OR representative.verifiedPhone = true)")
      .innerJoin(CompanyAgreement, 'agreement', 'agreement.prospectId = prospect.id AND agreement.revokedAt IS NULL')
      .innerJoin(OpportunityDisclosure, 'disclosure', 'disclosure.agreementId = agreement.id AND disclosure.opportunityId = followUp.opportunityId AND disclosure.recipientId = link.userId AND disclosure.companyAccountLinkId = link.id AND disclosure.revokedAt IS NULL')
      .innerJoin(Opportunity, 'notice', 'notice.id = followUp.opportunityId AND notice.status = :published AND notice.deadline IS NOT NULL', { published: 'published' })
      .leftJoin(CompanyOpportunityFollowUpEvent, 'event', "event.followUpId = followUp.id AND event.origin = 'company'")
      .select('followUp.id', 'followUpId')
      .addSelect('prospect.id', 'prospectId')
      .addSelect('prospect.name', 'companyName')
      .addSelect('notice.id', 'opportunityId')
      .addSelect('notice.title', 'title')
      .addSelect('notice.deadline <= CURRENT_TIMESTAMP', 'expired')
      .addSelect('event.id', 'eventId')
      .addSelect('event.type', 'eventType')
      .addSelect('event.details', 'eventDetails')
      .addSelect('event.createdById', 'eventCreatedById')
      .addSelect('event.createdAt', 'eventCreatedAt')
      .orderBy('prospect.name', 'ASC')
      .addOrderBy('notice.title', 'ASC')
      .addOrderBy('event.createdAt', 'DESC')
      .addOrderBy('event.id', 'DESC')
      .getRawMany<{
        followUpId: string; prospectId: string; companyName: string; opportunityId: string; title: string; expired: boolean;
        eventId: string | null; eventType: CompanyDeclarationType; eventDetails: string; eventCreatedById: string; eventCreatedAt: Date;
      }>();
    const result = new Map<string, {
      prospectId: string; companyName: string; opportunityId: string; title: string; expired: boolean;
      declarations: { id: string; type: CompanyDeclarationType; details: string; createdById: string; createdAt: Date }[];
    }>();
    for (const row of rows) {
      let item = result.get(row.followUpId);
      if (!item) {
        item = { prospectId: row.prospectId, companyName: row.companyName, opportunityId: row.opportunityId, title: row.title, expired: row.expired, declarations: [] };
        result.set(row.followUpId, item);
      }
      if (row.eventId) item.declarations.push({ id: row.eventId, type: row.eventType, details: row.eventDetails, createdById: row.eventCreatedById, createdAt: row.eventCreatedAt });
    }
    return [...result.values()];
  }

  async follow(userId: string, prospectId: string, opportunityId: string) {
    this.assertEnabled();
    try {
      return await this.db.transaction(async (manager) => {
        await this.assertAuthorized(userId, prospectId, opportunityId, manager, true);
        const followUp = await manager.save(CompanyOpportunityFollowUp, { prospectId, opportunityId, createdById: userId });
        return { id: followUp.id };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' &&
        'constraint' in error && error.constraint === 'IDX_company_opportunity_follow_ups_unique') {
        throw new ConflictException('Cet avis est déjà suivi pour cette entreprise');
      }
      throw error;
    }
  }

  async declare(userId: string, prospectId: string, opportunityId: string, input: Record<string, unknown>) {
    this.assertEnabled();
    const type = input?.type;
    if (type !== 'connection' && type !== 'application' && type !== 'result') throw new BadRequestException('Type de déclaration invalide');
    const details = requiredText(input.details, 'Détails', 2000);
    return this.db.transaction(async (manager) => {
      await this.assertAuthorized(userId, prospectId, opportunityId, manager, false);
      const followUp = await manager.findOne(CompanyOpportunityFollowUp, {
        where: { prospectId, opportunityId }, lock: { mode: 'pessimistic_read' },
      });
      if (!followUp) throw new ForbiddenException('Un suivi autorisé est requis');
      const event = await manager.save(CompanyOpportunityFollowUpEvent, { followUpId: followUp.id, type, details, origin: 'company', createdById: userId });
      return { id: event.id };
    });
  }
}
