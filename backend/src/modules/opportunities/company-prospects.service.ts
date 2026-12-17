import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, MoreThan, Not, Repository } from 'typeorm';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CompanyProspectRevision, type CompanyProspectDetails } from '../../entities/company-prospect-revision.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { requiredText, validSourceUrl, validateTrades } from './opportunity-policy.js';
import { isUUID } from 'class-validator';
import { CCIMA_SOURCE } from './ccima-import.service.js';

type DuplicateReason = 'name' | 'current_source' | 'previous_source';

function normalizedCompanyName(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function matchCompanyOpportunity(prospect: Pick<CompanyProspect, 'trades' | 'location'>, notice: Pick<Opportunity, 'trades' | 'location'>) {
  const trades = prospect.trades.filter((trade) => notice.trades.includes(trade));
  if (!trades.length) return null;
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const sameLocation = Boolean(prospect.location.trim() && notice.location.trim() && normalize(prospect.location) === normalize(notice.location));
  return { trades, sameLocation };
}

function prospectDetails(input: Record<string, unknown>): CompanyProspectDetails {
  const trades = validateTrades(input.trades);
  if (!trades.length) throw new BadRequestException('Au moins un métier est requis');
  const observedOn = input.sourceObservedOn;
  if (observedOn !== undefined && observedOn !== null && observedOn !== '') {
    if (typeof observedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(observedOn)) throw new BadRequestException('Date de consultation invalide');
    const date = new Date(`${observedOn}T00:00:00.000Z`);
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Douala' });
    if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.toISOString().slice(0, 10) !== observedOn || observedOn > today) {
      throw new BadRequestException('La date de consultation doit être valide et ne pas être future');
    }
  }
  return {
    name: requiredText(input.name, 'Nom', 200),
    sourceUrl: validSourceUrl(input.sourceUrl),
    sourceObservedOn: typeof observedOn === 'string' && observedOn !== '' ? observedOn : null,
    activity: requiredText(input.activity, 'Activité', 2000),
    location: input.location === undefined || input.location === '' ? '' : requiredText(input.location, 'Localisation', 200),
    trades,
  };
}

function validRevision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 2147483647) {
    throw new BadRequestException('Version de la fiche invalide');
  }
  return value;
}

@Injectable()
export class CompanyProspectsService {
  constructor(
    @InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>,
    @InjectRepository(Opportunity) private readonly opportunities: Repository<Opportunity>,
    private readonly db: DataSource,
  ) {}

  list() {
    return this.prospects.find({ order: { createdAt: 'DESC', id: 'ASC' } });
  }

  async findDuplicates(input: Record<string, unknown>) {
    if (input.name !== undefined && typeof input.name !== 'string') throw new BadRequestException('Nom invalide');
    if (input.sourceUrl !== undefined && typeof input.sourceUrl !== 'string') throw new BadRequestException('Lien source invalide');
    const name = typeof input.name === 'string' && input.name.trim() ? requiredText(input.name, 'Nom', 200) : '';
    const sourceUrl = typeof input.sourceUrl === 'string' && input.sourceUrl.trim() ? validSourceUrl(input.sourceUrl) : '';
    if (!name && !sourceUrl) throw new BadRequestException('Renseignez un nom ou une source');
    const excludeId = input.excludeId;
    if (excludeId !== undefined && (typeof excludeId !== 'string' || !isUUID(excludeId))) throw new BadRequestException('Identifiant de prospect invalide');
    const excludedProspectId = typeof excludeId === 'string' ? excludeId.toLowerCase() : undefined;

    const sharedSource = sourceUrl === CCIMA_SOURCE;
    const [prospects, historicalSources] = await Promise.all([
      this.prospects.find({
        select: { id: true, name: true, sourceUrl: true, location: true, status: true },
        order: { createdAt: 'DESC', id: 'ASC' },
      }),
      sourceUrl && !sharedSource ? this.db.getRepository(CompanyProspectRevision).createQueryBuilder('revision')
        .select('DISTINCT revision.prospectId', 'prospectId')
        .where(`revision."previousValues" ->> 'sourceUrl' = :sourceUrl OR revision."updatedValues" ->> 'sourceUrl' = :sourceUrl`, { sourceUrl })
        .getRawMany<{ prospectId: string }>() : Promise.resolve([]),
    ]);
    const historicalIds = new Set(historicalSources.map((item) => item.prospectId));
    const normalizedName = normalizedCompanyName(name);
    const matches = prospects.flatMap((prospect) => {
      if (prospect.id === excludedProspectId) return [];
      const reasons: DuplicateReason[] = [];
      if (normalizedName && normalizedCompanyName(prospect.name) === normalizedName) reasons.push('name');
      if (sourceUrl && !sharedSource && prospect.sourceUrl === sourceUrl) reasons.push('current_source');
      if (sourceUrl && historicalIds.has(prospect.id) && prospect.sourceUrl !== sourceUrl) reasons.push('previous_source');
      return reasons.length ? [{ ...prospect, reasons }] : [];
    });
    const rank = (reasons: DuplicateReason[]) => Number(reasons.includes('current_source') || reasons.includes('previous_source')) * 2 + Number(reasons.includes('name'));
    matches.sort((a, b) => rank(b.reasons) - rank(a.reasons));
    return { items: matches.slice(0, 20), truncated: matches.length > 20 };
  }

  async create(userId: string, input: Record<string, unknown>) {
    const prospect = this.prospects.create({
      ...prospectDetails(input),
      createdById: userId,
    });
    try {
      return await this.prospects.save(prospect);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        throw new ConflictException('Cette source est déjà enregistrée');
      }
      throw error;
    }
  }

  async revisions(id: string) {
    if (!await this.prospects.existsBy({ id })) throw new NotFoundException('Prospect introuvable');
    return this.db.getRepository(CompanyProspectRevision).find({ where: { prospectId: id }, order: { revision: 'DESC' } });
  }

  async update(id: string, userId: string, input: Record<string, unknown>) {
    const revision = validRevision(input.revision);
    if (revision === 2147483647) throw new ConflictException('Le nombre maximal de modifications est atteint');
    const updatedValues = prospectDetails(input);
    return this.db.transaction(async (manager) => {
      const prospect = await manager.findOne(CompanyProspect, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!prospect) throw new NotFoundException('Prospect introuvable');
      if (prospect.status !== 'pending') throw new ConflictException('Seuls les prospects en attente peuvent être corrigés');
      if (prospect.revision !== revision) throw new ConflictException('La fiche a été modifiée ; actualisez-la avant de continuer');
      const previousValues: CompanyProspectDetails = {
        name: prospect.name, sourceUrl: prospect.sourceUrl, sourceObservedOn: prospect.sourceObservedOn, activity: prospect.activity,
        location: prospect.location, trades: prospect.trades,
      };
      if (!Object.prototype.hasOwnProperty.call(input, 'sourceObservedOn') && updatedValues.sourceUrl === prospect.sourceUrl) {
        updatedValues.sourceObservedOn = prospect.sourceObservedOn;
      }
      if (JSON.stringify(previousValues) === JSON.stringify(updatedValues)) throw new BadRequestException('Aucune modification à enregistrer');
      Object.assign(prospect, updatedValues, { revision: revision + 1 });
      try {
        await manager.save(CompanyProspect, prospect);
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
          throw new ConflictException('Cette source est déjà enregistrée');
        }
        throw error;
      }
      await manager.save(CompanyProspectRevision, { prospectId: id, revision: prospect.revision, previousValues, updatedValues, createdById: userId });
      return prospect;
    });
  }

  async review(id: string, userId: string, status: unknown, expectedRevision: unknown) {
    if (status !== 'verified' && status !== 'rejected') throw new BadRequestException('Décision invalide');
    const revision = validRevision(expectedRevision);
    if (status === 'verified') {
      const prospect = await this.prospects.findOneBy({ id });
      if (prospect?.ccimaRecordId != null && !prospect.trades.length) throw new BadRequestException('Choisissez au moins un métier avant de vérifier ce prospect');
    }
    const result = await this.prospects.update({ id, status: 'pending', revision }, { status, reviewedById: userId, reviewedAt: new Date() });
    if (!result.affected) {
      const prospect = await this.prospects.findOneBy({ id });
      if (!prospect) throw new NotFoundException('Prospect introuvable');
      if (prospect.status === 'pending') throw new ConflictException('La fiche a été modifiée ; actualisez-la avant de continuer');
      throw new ConflictException('Ce prospect a déjà été examiné');
    }
    return this.prospects.findOneByOrFail({ id });
  }

  async clearImportedContacts(id: string, userId: string) {
    const result = await this.prospects.update({ id, ccimaRecordId: Not(IsNull()) }, {
      contactName: null, contactPhone: null, contactEmail: null, contactReviewAt: null,
      contactClearedAt: new Date(), contactClearedById: userId,
    });
    if (!result.affected) throw new NotFoundException('Prospect CCIMA introuvable');
    return { cleared: true };
  }

  async matches(id: string) {
    const prospect = await this.prospects.findOneBy({ id });
    if (!prospect) throw new NotFoundException('Prospect introuvable');
    if (prospect.status !== 'verified') throw new BadRequestException('Le prospect doit être vérifié');
    const notices = await this.opportunities.find({
      where: { status: 'published', deadline: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });
    return notices.flatMap((notice) => {
      const match = matchCompanyOpportunity(prospect, notice);
      return match ? [{ notice, ...match }] : [];
    }).sort((a, b) => Number(b.sameLocation) - Number(a.sameLocation) || b.trades.length - a.trades.length);
  }
}
