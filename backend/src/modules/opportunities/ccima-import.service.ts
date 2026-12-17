import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { load } from 'cheerio';
import { Repository } from 'typeorm';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { fetchSource } from './opportunity-sources.js';

export const CCIMA_SOURCE = 'https://ccima.cm/espace-entreprise/base-de-donnees-des-entreprises/';

type CcimaRow = {
  ccimaRecordId: number;
  name: string;
  activity: string;
  location: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
};

export function parseCcima(html: string): CcimaRow[] {
  const $ = load(html);
  const tables = $('table').filter((_, table) => {
    const header = $(table).find('tr').first().text().toUpperCase();
    return header.includes('RAISON SOCIALE') && header.includes('REPRÉSENTANT') && header.includes('ACTIVIT');
  });
  if (tables.length !== 1) throw new BadRequestException('Structure de la base CCIMA non reconnue');
  const rows: CcimaRow[] = [];
  const ids = new Set<number>();
  tables.first().find('tr').slice(1).each((_, tr) => {
    const cells = $(tr).find('td').toArray().map((cell) => $(cell).text().replace(/\s+/g, ' ').trim());
    if (!cells.length) return;
    const id = Number(cells[0]);
    if (cells.length < 10 || !/^\d+$/.test(cells[0]) || !Number.isSafeInteger(id) || id < 1 || ids.has(id) || !cells[1] || cells[1].length > 200 || cells[4].length > 200) {
      throw new BadRequestException('Fiche CCIMA invalide : import interrompu');
    }
    ids.add(id);
    rows.push({
      ccimaRecordId: id, name: cells[1], activity: cells[9], location: cells[4],
      contactName: cells[3] || null, contactPhone: cells[6] || null, contactEmail: cells[7] || null,
    });
  });
  if (!rows.length || rows.length > 2000) throw new BadRequestException('Nombre de fiches CCIMA inattendu : import interrompu');
  return rows;
}

@Injectable()
export class CcimaImportService {
  constructor(@InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>) {}

  async import(userId: string) {
    const { html } = await fetchSource(CCIMA_SOURCE);
    const rows = parseCcima(html);
    return this.prospects.manager.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('company_prospects_ccima_import'))`);
      const prospects = manager.getRepository(CompanyProspect);
      const existing = await prospects.find({
        select: { ccimaRecordId: true, name: true },
        where: rows.map((row) => ({ ccimaRecordId: row.ccimaRecordId })),
      });
      const byId = new Map(existing.map((item) => [item.ccimaRecordId, item.name]));
      const conflicts = rows.filter((row) => byId.has(row.ccimaRecordId) && byId.get(row.ccimaRecordId) !== row.name).length;
      const now = new Date();
      const reviewAt = new Date(now);
      reviewAt.setUTCFullYear(reviewAt.getUTCFullYear() + 1);
      if (reviewAt.getUTCMonth() !== now.getUTCMonth()) reviewAt.setUTCDate(0);
      const observedOn = now.toLocaleDateString('sv-SE', { timeZone: 'Africa/Douala' });
      const pending = rows.filter((row) => !byId.has(row.ccimaRecordId));
      if (!pending.length) return { found: rows.length, imported: 0, existing: rows.length - conflicts, conflicts };
      const result = await prospects.createQueryBuilder().insert().values(pending.map((row) => ({
        ...row, sourceUrl: CCIMA_SOURCE, sourceObservedOn: observedOn, trades: [],
        createdById: userId, contactReviewAt: row.contactName || row.contactPhone || row.contactEmail ? reviewAt : null,
      }))).returning('id').execute();
      const imported = result.raw.length;
      return { found: rows.length, imported, existing: rows.length - conflicts - imported, conflicts };
    });
  }
}
