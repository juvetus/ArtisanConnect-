import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { load } from 'cheerio';
import { Repository } from 'typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { fetchSource } from '../opportunities/opportunity-sources.js';

const SIGEMIB = 'https://www.sigemib.cm/craftsmen';
const MINPMEESA = 'https://www.minpmeesa.cm/site/artisanat/villages-artisanaux/';
type Source = ArtisanSourceLead['source'];
type SourceLead = Pick<ArtisanSourceLead, 'source' | 'sourceKey' | 'kind' | 'sourceUrl' | 'name' | 'location' | 'activity' | 'contactName' | 'contactPhone' | 'contactEmail'>;

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const normalized = (value: string) => clean(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function parseSigemibList(html: string): { leads: SourceLead[]; pages: number } {
  const $ = load(html);
  const cards = $('.team-block');
  if (!cards.length || cards.length > 100) throw new BadRequestException('Structure de la liste SIGEMIB non reconnue');
  const leads: SourceLead[] = [];
  cards.each((_, card) => {
    const url = new URL($(card).find('a[href]').first().attr('href') || '', SIGEMIB);
    const match = url.pathname.match(/^\/craftsmen\/([a-f0-9-]{36})$/i);
    const name = clean($(card).find('.name').first().text());
    const location = clean($(card).find('.designation').first().text());
    if (url.origin !== new URL(SIGEMIB).origin || !match || !name || name.length > 300 || location.length > 500) {
      throw new BadRequestException('Fiche SIGEMIB invalide : import interrompu');
    }
    leads.push({ source: 'sigemib', sourceKey: match[1].toLowerCase(), kind: 'artisan', sourceUrl: `${SIGEMIB}/${match[1].toLowerCase()}`, name, location, activity: '', contactName: null, contactPhone: null, contactEmail: null });
  });
  let pages = 1;
  $('a[href*="page="]').each((_, link) => {
    const url = new URL($(link).attr('href') || '', SIGEMIB);
    if (url.origin !== new URL(SIGEMIB).origin || url.pathname !== '/craftsmen') return;
    const page = Number(url.searchParams.get('page'));
    if (!Number.isInteger(page) || page < 1 || page > 10) throw new BadRequestException('Pagination SIGEMIB inattendue');
    pages = Math.max(pages, page);
  });
  return { leads, pages };
}

export function parseSigemibContact(html: string, lead: SourceLead): SourceLead {
  const $ = load(html);
  if (normalized($('h1').first().text()) !== normalized(lead.name)) throw new BadRequestException('Profil SIGEMIB incohérent : import interrompu');
  const activity = clean($('.testimonial-block .text .inner').first().text());
  if (activity.length > 2000) throw new BadRequestException('Description SIGEMIB trop longue');
  let phone: string | null = null;
  let email: string | null = null;
  let phoneFound = false;
  let emailFound = false;
  let locationFound = false;
  $('.info-block').each((_, block) => {
    const label = normalized($(block).find('strong').first().text());
    const value = clean($(block).find('li').eq(1).text());
    if ((label === 'telephone' || label === 'email') && value.length > 500) throw new BadRequestException('Coordonnées SIGEMIB trop longues');
    if (label === 'telephone') {
      if (phoneFound) throw new BadRequestException('Coordonnées SIGEMIB ambiguës');
      phoneFound = true; phone = value || null;
    }
    if (label === 'email') {
      if (emailFound) throw new BadRequestException('Coordonnées SIGEMIB ambiguës');
      emailFound = true; email = value || null;
    }
    if (label === 'localisation') locationFound = true;
  });
  if (!phoneFound || !locationFound) throw new BadRequestException('Structure du profil SIGEMIB non reconnue');
  return { ...lead, activity, contactPhone: phone, contactEmail: email };
}

export function parseVillages(html: string): SourceLead[] {
  const $ = load(html);
  const tables = $('table').filter((_, table) => {
    const header = normalized($(table).find('tr').first().text());
    return header.includes('villages artisanaux') && header.includes('localisation') && header.includes('coordonateur') && header.includes('contacts');
  });
  if (tables.length !== 1) throw new BadRequestException('Structure MINPMEESA non reconnue');
  const leads: SourceLead[] = [];
  const keys = new Set<string>();
  tables.first().find('tr').slice(1).each((_, tr) => {
    const cells = $(tr).find('td').toArray().map((cell) => clean($(cell).text()));
    if (!cells.length) return;
    const [key, name, location, contactName, contactPhone] = cells;
    if (cells.length !== 5 || !/^\d+$/.test(key) || keys.has(key) || !name || !location || name.length > 500 || location.length > 1000 || contactName.length > 500 || contactPhone.length > 500) {
      throw new BadRequestException('Village MINPMEESA invalide : import interrompu');
    }
    keys.add(key);
    leads.push({ source: 'minpmeesa', sourceKey: key, kind: 'village', sourceUrl: MINPMEESA, name, location, activity: '', contactName: contactName || null, contactPhone: contactPhone || null, contactEmail: null });
  });
  if (!leads.length || leads.length > 100) throw new BadRequestException('Nombre de villages MINPMEESA inattendu');
  return leads;
}

@Injectable()
export class ArtisanSourceLeadsService {
  constructor(@InjectRepository(ArtisanSourceLead) private readonly leads: Repository<ArtisanSourceLead>) {}

  list() {
    return this.leads.find({ order: { source: 'ASC', name: 'ASC', id: 'ASC' } });
  }

  async import(source: Source, userId: string) {
    let rows: SourceLead[];
    if (source === 'minpmeesa') {
      rows = parseVillages((await fetchSource(MINPMEESA)).html);
    } else {
      const first = parseSigemibList((await fetchSource(SIGEMIB)).html);
      rows = first.leads;
      for (let page = 2; page <= first.pages; page++) {
        const next = parseSigemibList((await fetchSource(`${SIGEMIB}?page=${page}`)).html);
        if (next.pages > first.pages) throw new BadRequestException('Pagination SIGEMIB instable');
        rows.push(...next.leads);
      }
      if (rows.length > 100 || new Set(rows.map((row) => row.sourceKey)).size !== rows.length) throw new BadRequestException('Profils SIGEMIB dupliqués ou trop nombreux');
      const detailed: SourceLead[] = [];
      for (const row of rows) detailed.push(parseSigemibContact((await fetchSource(row.sourceUrl)).html, row));
      rows = detailed;
    }
    return this.leads.manager.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('artisan_source_leads_import'))`);
      const repo = manager.getRepository(ArtisanSourceLead);
      const existing = await repo.find({ where: { source }, select: { sourceKey: true, name: true } });
      const names = new Map(existing.map((lead) => [lead.sourceKey, lead.name]));
      const conflicts = rows.filter((row) => names.has(row.sourceKey) && names.get(row.sourceKey) !== row.name).length;
      const pending = rows.filter((row) => !names.has(row.sourceKey));
      if (pending.length) {
        const now = new Date();
        const reviewAt = new Date(now);
        reviewAt.setUTCFullYear(reviewAt.getUTCFullYear() + 1);
        if (reviewAt.getUTCMonth() !== now.getUTCMonth()) reviewAt.setUTCDate(0);
        await repo.insert(pending.map((row) => ({
          ...row, createdById: userId,
          contactReviewAt: row.kind === 'artisan' || row.contactName || row.contactPhone || row.contactEmail ? reviewAt : null,
        })));
      }
      return { found: rows.length, imported: pending.length, existing: rows.length - pending.length - conflicts, conflicts };
    });
  }

  async clearContacts(id: string, userId: string) {
    const result = await this.leads.update({ id }, { contactName: null, contactPhone: null, contactEmail: null, contactReviewAt: null, contactClearedAt: new Date(), contactClearedById: userId });
    if (!result.affected) throw new NotFoundException('Fiche source introuvable');
    return { cleared: true };
  }
}
