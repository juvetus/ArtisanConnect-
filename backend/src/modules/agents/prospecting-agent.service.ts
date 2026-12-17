import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';
import { CompanyProspectsService } from '../opportunities/company-prospects.service.js';
import { OPPORTUNITY_TRADES } from '../opportunities/opportunity-policy.js';
import { CATEGORY_KEYWORDS } from './qualification-agent.service.js';

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function suggestProspectTrades(activity: string, company: boolean) {
  const text = ` ${normalize(activity)} `;
  return CATEGORY_KEYWORDS.flatMap(({ category, keywords }) => {
    if (company && !OPPORTUNITY_TRADES.some((trade) => trade === category)) return [];
    const evidence = keywords.filter((keyword) => {
      const normalized = normalize(keyword);
      return normalized && text.includes(` ${normalized} `);
    });
    return evidence.length ? [{ trade: category, evidence }] : [];
  });
}

@Injectable()
export class ProspectingAgentService {
  constructor(
    @InjectRepository(ArtisanSourceLead) private readonly artisans: Repository<ArtisanSourceLead>,
    @InjectRepository(CompanyProspect) private readonly companies: Repository<CompanyProspect>,
    private readonly companyProspects: CompanyProspectsService,
    private readonly executions: AgentExecutionsService,
  ) {}

  async analyze(kind: 'artisan' | 'company', id: string) {
    let activity: string;
    let subject: 'artisan' | 'village' | 'company';
    let duplicates: { id: string; name: string; location: string; reasons: string[] }[];
    let truncated: boolean;

    if (kind === 'company') {
      const company = await this.companies.findOne({
        where: { id }, select: { name: true, activity: true, sourceUrl: true },
      });
      if (!company) throw new NotFoundException('Prospect entreprise introuvable');
      activity = company.activity;
      subject = 'company';
      const result = await this.companyProspects.findDuplicates({ name: company.name, sourceUrl: company.sourceUrl, excludeId: id });
      duplicates = result.items.map(({ id: duplicateId, name, location, reasons }) => ({ id: duplicateId, name, location, reasons }));
      truncated = result.truncated;
    } else {
      const lead = await this.artisans.findOne({
        where: { id }, select: { name: true, kind: true, location: true, activity: true },
      });
      if (!lead) throw new NotFoundException('Fiche source introuvable');
      activity = lead.activity;
      subject = lead.kind;
      const candidates = await this.artisans.find({
        select: { id: true, name: true, location: true, kind: true },
        where: { kind: lead.kind },
        order: { name: 'ASC', id: 'ASC' },
      });
      const name = normalize(lead.name);
      const location = normalize(lead.location);
      const matches = candidates.filter((candidate) => candidate.id !== id && name && normalize(candidate.name) === name)
        .map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          location: candidate.location,
          reasons: location && normalize(candidate.location) === location ? ['name', 'location'] : ['name'],
        }));
      duplicates = matches.slice(0, 20);
      truncated = matches.length > 20;
    }

    const trades = subject === 'village' ? [] : suggestProspectTrades(activity, subject === 'company');
    await this.executions.record({
      agent: 'prospecting', trigger: 'admin', outcome: 'review_required', automatic: false,
      details: { subject, tradeCount: trades.length, duplicateCount: duplicates.length, truncated },
    });
    return { subject, trades, duplicates, truncated };
  }
}
