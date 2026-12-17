import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { CompanyProspects1762700000000 } from '../../database/migrations/1762700000000-company-prospects.js';
import { CompanyProspectRevisions1763300000000 } from '../../database/migrations/1763300000000-company-prospect-revisions.js';
import { CompanyProspectSourceDate1763400000000 } from '../../database/migrations/1763400000000-company-prospect-source-date.js';
import { CcimaCompanyImport1764500000000 } from '../../database/migrations/1764500000000-ccima-company-import.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CompanyProspectRevision } from '../../entities/company-prospect-revision.entity.js';
import { CCIMA_SOURCE, CcimaImportService, parseCcima } from './ccima-import.service.js';
import { CompanyProspectsService } from './company-prospects.service.js';
import { fetchSource } from './opportunity-sources.js';

vi.mock('./opportunity-sources.js', () => ({ fetchSource: vi.fn() }));

const row = (id: number, name: string, contact = 'Contact') =>
  `<tr>${[id, name, '', contact, 'Douala', '', contact ? '600000000' : '', contact ? 'a@example.test' : '', '', 'Bois'].map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
const table = (rows: string) => `<table><tr><th>Raison sociale</th><th>Représentant</th><th>Activité</th></tr>${rows}</table>`;

describe('CCIMA parser', () => {
  it('extracts rows without assigning trades', () => {
    expect(parseCcima(table(row(1, 'Société') + row(2, 'Autre', '')))).toEqual([
      { ccimaRecordId: 1, name: 'Société', activity: 'Bois', location: 'Douala', contactName: 'Contact', contactPhone: '600000000', contactEmail: 'a@example.test' },
      { ccimaRecordId: 2, name: 'Autre', activity: 'Bois', location: 'Douala', contactName: null, contactPhone: null, contactEmail: null },
    ]);
  });

  it('rejects unknown structure, invalid rows and duplicate source numbers', () => {
    expect(() => parseCcima('<table></table>')).toThrow();
    expect(() => parseCcima(table('<tr><td>1</td></tr>'))).toThrow();
    expect(() => parseCcima(table(row(1, 'A') + row(1, 'B')))).toThrow();
  });
});

const enabled = process.env.CCIMA_INTEGRATION === 'true';
const schema = `ccima_test_${randomUUID().replaceAll('-', '')}`;

describe.skipIf(!enabled)('CCIMA import on local PostgreSQL', () => {
  let db: DataSource;
  let created = false;
  const adminId = randomUUID();

  beforeAll(async () => {
    const host = process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('Integration tests require a local database');
    db = new DataSource({
      type: 'postgres', host, port: Number(process.env.DB_PORT || 5432),
      username: process.env.DB_USERNAME || 'artisan', password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE || 'artisan_connect', schema,
      entities: [CompanyProspect, CompanyProspectRevision], synchronize: false,
      extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await db.query('CREATE TABLE "users" ("id" uuid PRIMARY KEY)');
    await db.query('INSERT INTO "users" ("id") VALUES ($1)', [adminId]);
    const runner = db.createQueryRunner();
    try {
      await new CompanyProspects1762700000000().up(runner);
      await new CompanyProspectRevisions1763300000000().up(runner);
      await new CompanyProspectSourceDate1763400000000().up(runner);
      await runner.query('DROP INDEX "IDX_company_prospects_source_url"');
      await runner.query('CREATE UNIQUE INDEX "IDX_1bf39c25061850753f2f01b5ad" ON "company_prospects" ("sourceUrl")');
      await new CcimaCompanyImport1764500000000().up(runner);
    } finally { await runner.release(); }
  });

  afterAll(async () => {
    if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    if (db?.isInitialized) await db.destroy();
  });

  it('serializes imports, retains pending status and never restores cleared contacts', async () => {
    vi.mocked(fetchSource).mockResolvedValue({ html: table(row(1, 'Première') + row(2, 'Seconde', '')), response: new Response() });
    const repo = db.getRepository(CompanyProspect);
    const importer = new CcimaImportService(repo);
    const service = new CompanyProspectsService(repo, {} as never, db);
    const results = await Promise.all([importer.import(adminId), importer.import(adminId)]);
    expect(results.map((result) => result.imported).sort()).toEqual([0, 2]);
    expect(results.map((result) => result.existing).sort()).toEqual([0, 2]);
    const imported = await repo.findOneByOrFail({ ccimaRecordId: 1 });
    expect(imported).toMatchObject({ name: 'Première', sourceUrl: CCIMA_SOURCE, status: 'pending', trades: [], contactName: 'Contact' });
    expect(imported.contactReviewAt!.getTime() - Date.now()).toBeGreaterThan(364 * 86400000);
    expect(imported.contactReviewAt!.getTime() - Date.now()).toBeLessThan(367 * 86400000);
    expect((await repo.findOneByOrFail({ ccimaRecordId: 2 })).contactReviewAt).toBeNull();
    await expect(service.review(imported.id, adminId, 'verified', imported.revision)).rejects.toThrow();
    expect((await service.findDuplicates({ sourceUrl: CCIMA_SOURCE })).items).toHaveLength(0);
    expect((await service.findDuplicates({ sourceUrl: CCIMA_SOURCE, name: 'Premiere' })).items).toHaveLength(1);
    await service.clearImportedContacts(imported.id, adminId);
    await importer.import(adminId);
    expect(await repo.findOneByOrFail({ id: imported.id })).toMatchObject({
      contactName: null, contactPhone: null, contactEmail: null, contactReviewAt: null, contactClearedById: adminId,
    });
    vi.mocked(fetchSource).mockResolvedValue({ html: table(row(1, 'Nom différent') + row(2, 'Seconde', '')), response: new Response() });
    expect(await importer.import(adminId)).toEqual({ found: 2, imported: 0, existing: 1, conflicts: 1 });
    expect((await repo.findOneByOrFail({ id: imported.id })).name).toBe('Première');
    const runner = db.createQueryRunner();
    try { await expect(new CcimaCompanyImport1764500000000().down(runner)).rejects.toThrow('plusieurs prospects partagent une source'); }
    finally { await runner.release(); }
  });
});
