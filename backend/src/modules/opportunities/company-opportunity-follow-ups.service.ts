import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../../entities/company-opportunity-follow-up.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { requiredText } from './opportunity-policy.js';

@Injectable()
export class CompanyOpportunityFollowUpsService {
  constructor(
    @InjectRepository(CompanyOpportunityFollowUp) private readonly followUps: Repository<CompanyOpportunityFollowUp>,
    @InjectRepository(CompanyOpportunityFollowUpEvent) private readonly events: Repository<CompanyOpportunityFollowUpEvent>,
    @InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>,
    @InjectRepository(Opportunity) private readonly opportunities: Repository<Opportunity>,
  ) {}

  async list(prospectId: string) {
    if (!await this.prospects.existsBy({ id: prospectId })) throw new NotFoundException('Prospect introuvable');
    const records = await this.followUps.find({ where: { prospectId }, order: { createdAt: 'DESC' } });
    if (!records.length) return [];
    const [notices, events] = await Promise.all([
      this.opportunities.find({ where: { id: In(records.map((record) => record.opportunityId)) }, select: { id: true, title: true, status: true, deadline: true } }),
      this.events.find({ where: { followUpId: In(records.map((record) => record.id)) }, order: { createdAt: 'DESC', id: 'DESC' } }),
    ]);
    const noticesById = new Map(notices.map((notice) => [notice.id, notice]));
    return records.map((record) => {
      const notice = noticesById.get(record.opportunityId);
      if (!notice) throw new Error('Données de suivi incohérentes');
      return { ...record, notice, events: events.filter((event) => event.followUpId === record.id) };
    });
  }

  async create(prospectId: string, opportunityId: string, userId: string) {
    const prospect = await this.prospects.findOneBy({ id: prospectId });
    if (!prospect) throw new NotFoundException('Prospect introuvable');
    if (prospect.status !== 'verified') throw new BadRequestException('Le prospect doit être vérifié');
    const notice = await this.opportunities.findOne({ where: { id: opportunityId }, select: { id: true, status: true } });
    if (!notice || !['published', 'archived'].includes(notice.status)) throw new BadRequestException('Un avis publié ou archivé est requis');
    try {
      return await this.followUps.save({ prospectId, opportunityId, createdById: userId });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' &&
        'constraint' in error && error.constraint === 'IDX_company_opportunity_follow_ups_unique') {
        throw new ConflictException('Cet avis est déjà suivi pour cette entreprise');
      }
      throw error;
    }
  }

  async addEvent(prospectId: string, followUpId: string, userId: string, input: Record<string, unknown>) {
    const followUp = await this.followUps.findOneBy({ id: followUpId, prospectId });
    if (!followUp) throw new NotFoundException('Suivi introuvable');
    const type = input.type;
    if (type !== 'connection' && type !== 'application' && type !== 'result' && type !== 'note') {
      throw new BadRequestException('Type de suivi invalide');
    }
    return this.events.save({ followUpId, type, details: requiredText(input.details, 'Détails', 2000), createdById: userId });
  }
}
