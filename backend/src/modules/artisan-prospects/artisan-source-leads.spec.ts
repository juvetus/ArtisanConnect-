import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ArtisanSourceLeads1764600000000 } from '../../database/migrations/1764600000000-artisan-source-leads.js';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { ArtisanProspectsController } from './artisan-prospects.controller.js';
import { ArtisanProspectsService } from './artisan-prospects.service.js';
import { ArtisanSourceLeadsService, parseSigemibContact, parseSigemibList, parseVillages } from './artisan-source-leads.service.js';
import * as sources from '../opportunities/opportunity-sources.js';

const id = '11111111-1111-4111-8111-111111111111';
const listing = `<div class="team-block"><a href="https://www.sigemib.cm/craftsmen/${id}"><h6 class="name">Artisan Test</h6><span class="designation">Douala</span></a></div>`;
const profile = '<h1>Artisan Test</h1><div class="testimonial-block"><div class="text"><div class="inner">Travail du bois</div></div></div><div class="info-block"><ul><li><strong>Téléphone</strong></li><li>600000000</li></ul></div><div class="info-block"><ul><li><strong>Email</strong></li><li>test@example.test</li></ul></div><div class="info-block"><ul><li><strong>Localisation</strong></li><li>Douala</li></ul></div>';
const villages = '<table><tr><th>No</th><th>Villages artisanaux</th><th>Localisation</th><th>Coordonateur</th><th>Contacts</th></tr><tr><td>1</td><td>Village Test</td><td>Douala</td><td>Coordinateur</td><td>600000000</td></tr></table>';

describe('artisan source parsers', () => {
  it('distinguishes individual profiles from village partners and extracts contacts', () => {
    const listed = parseSigemibList(listing);
    expect(listed.pages).toBe(1);
    expect(parseSigemibContact(profile, listed.leads[0])).toMatchObject({ kind: 'artisan', sourceKey: id, activity: 'Travail du bois', contactPhone: '600000000', contactEmail: 'test@example.test' });
    expect(parseVillages(villages)).toMatchObject([{ kind: 'village', sourceKey: '1', contactName: 'Coordinateur' }]);
  });

  it('fails closed on malformed source data and changed profiles', () => {
    expect(() => parseSigemibList('<p>unavailable</p>')).toThrow();
    expect(() => parseSigemibContact('<h1>Other person</h1>', parseSigemibList(listing).leads[0])).toThrow();
    expect(() => parseVillages(villages.replace('<td>1</td>', '<td>x</td>'))).toThrow();
  });

  it('restricts imports and contact deletion to administrators with explicit approval', async () => {
    const importer = { list: vi.fn().mockResolvedValue([]), import: vi.fn().mockResolvedValue({ found: 1 }), clearContacts: vi.fn().mockResolvedValue({ cleared: true }) };
    const module = await Test.createTestingModule({
      controllers: [ArtisanProspectsController],
      providers: [{ provide: ArtisanProspectsService, useValue: {} }, { provide: ArtisanSourceLeadsService, useValue: importer }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string; id: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'artisan', id };
      next();
    });
    await app.init();
    try {
      const base = '/artisan-prospects/admin/sources';
      await request(app.getHttpServer()).get(base).expect(403);
      await request(app.getHttpServer()).post(`${base}/import`).send({ source: 'sigemib', approved: true }).expect(403);
      await request(app.getHttpServer()).post(`${base}/${id}/contacts/clear`).expect(403);
      await request(app.getHttpServer()).post(`${base}/import`).set('x-test-role', 'admin').send({ source: 'sigemib', approved: false }).expect(400);
      await request(app.getHttpServer()).post(`${base}/import`).set('x-test-role', 'admin').send({ source: 'unknown', approved: true }).expect(400);
      await request(app.getHttpServer()).post(`${base}/import`).set('x-test-role', 'admin').send({ source: 'sigemib', approved: true }).expect(201);
      await request(app.getHttpServer()).get(base).set('x-test-role', 'admin').expect(200, []);
      await request(app.getHttpServer()).post(`${base}/${id}/contacts/clear`).set('x-test-role', 'admin').expect(201);
      expect(importer.import).toHaveBeenCalledWith('sigemib', id);
      expect(importer.clearContacts).toHaveBeenCalledWith(id, id);
    } finally { await app.close(); }
  });
});

describe.skipIf(process.env.ARTISAN_SOURCES_LIVE !== 'true')('live source structure', () => {
  it('reads all listed source records without saving them', async () => {
    const first = parseSigemibList((await sources.fetchSource('https://www.sigemib.cm/craftsmen')).html);
    const all = [...first.leads];
    for (let page = 2; page <= first.pages; page++) all.push(...parseSigemibList((await sources.fetchSource(`https://www.sigemib.cm/craftsmen?page=${page}`)).html).leads);
    expect(new Set(all.map((lead) => lead.sourceKey)).size).toBe(all.length);
    for (const lead of all) parseSigemibContact((await sources.fetchSource(lead.sourceUrl)).html, lead);
    const villageRows = parseVillages((await sources.fetchSource('https://www.minpmeesa.cm/site/artisanat/villages-artisanaux/')).html);
    console.log(`SIGEMIB: ${all.length} profiles; MINPMEESA: ${villageRows.length} villages`);
    expect(all.length).toBeGreaterThan(0);
    expect(villageRows.length).toBeGreaterThan(0);
  }, 120000);
});

const schema = `artisan_source_test_${randomUUID().replaceAll('-', '')}`;
describe.skipIf(process.env.ARTISAN_SOURCES_INTEGRATION !== 'true')('artisan source imports on local PostgreSQL', () => {
  let db: DataSource;
  let created = false;
  beforeAll(async () => {
    const host = process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('Integration tests require a local database');
    db = new DataSource({ type: 'postgres', host, port: Number(process.env.DB_PORT || 5432), username: process.env.DB_USERNAME || 'artisan', password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE || 'artisan_connect', schema, entities: [ArtisanSourceLead], synchronize: false, extra: { options: `-c search_path=${schema},public` } });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    const runner = db.createQueryRunner();
    try { await new ArtisanSourceLeads1764600000000().up(runner); } finally { await runner.release(); }
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    if (db?.isInitialized) await db.destroy();
  });

  it('serializes imports, retains removed contacts, and reports changed village names', async () => {
    const mock = vi.spyOn(sources, 'fetchSource').mockImplementation(async (url) => ({
      html: url.includes('villages-artisanaux') ? villages : url.endsWith(id) ? profile : listing,
      response: new Response(),
    }));
    const repo = db.getRepository(ArtisanSourceLead);
    const service = new ArtisanSourceLeadsService(repo);
    const results = await Promise.all([service.import('sigemib', id), service.import('sigemib', id)]);
    expect(results.map((result) => result.imported).sort()).toEqual([0, 1]);
    const artisan = await repo.findOneByOrFail({ source: 'sigemib' });
    expect(artisan.contactReviewAt!.getTime() - Date.now()).toBeGreaterThan(364 * 86400000);
    await service.clearContacts(artisan.id, id);
    await service.import('sigemib', id);
    expect(await repo.findOneByOrFail({ id: artisan.id })).toMatchObject({ contactPhone: null, contactEmail: null, contactClearedById: id });
    expect(await service.import('minpmeesa', id)).toMatchObject({ imported: 1, conflicts: 0 });
    mock.mockImplementation(async (url) => ({ html: url.includes('villages-artisanaux') ? villages.replace('Village Test', 'Village modifié') : listing, response: new Response() }));
    expect(await service.import('minpmeesa', id)).toMatchObject({ imported: 0, conflicts: 1 });
    const runner = db.createQueryRunner();
    try { await expect(new ArtisanSourceLeads1764600000000().down(runner)).rejects.toThrow(); } finally { await runner.release(); }
  });
});
