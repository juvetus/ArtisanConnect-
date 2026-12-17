import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { CompanyInterest1764300000000 } from '../../database/migrations/1764300000000-company-interest.js';
import { CompanyInterest, CompanyInterestDelivery } from '../../entities/company-interest.entity.js';
import { ExternalGroupConnector } from '../../entities/external-group-connector.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { CompanyInterestService } from './company-interest.service.js';
import { CompanyInterestController } from './company-interest.controller.js';
import { CompanyInterestRateLimitGuard } from './company-interest-rate-limit.guard.js';

const enabled = process.env.COMPANY_INTEREST_INTEGRATION === 'true';
const schema = `company_interest_${randomUUID().replaceAll('-', '')}`;

describe.skipIf(!enabled)('company interest on isolated PostgreSQL', () => {
  let db: DataSource;
  let service: CompanyInterestService;
  let created = false;
  const adminId = randomUUID();
  const sourceId = randomUUID();
  const opportunityId = randomUUID();
  const whatsapp = { sendCompanyInterestNotification: vi.fn().mockResolvedValue({ success: true, messageId: 'test-id' }) };
  const email = { send: vi.fn().mockResolvedValue(true) };
  const input = {
    name: 'Entreprise test', activity: 'Menuiserie', location: 'Douala',
    trades: ['menuiserie'], phone: '+237 670 000 000', email: 'test@example.test',
    whatsappConsent: true, emailConsent: true, sourceProposalId: sourceId,
  };

  beforeAll(async () => {
    const host = process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('Tests require local PostgreSQL');
    db = new DataSource({
      type: 'postgres', host, port: Number(process.env.DB_PORT || 5432),
      username: process.env.DB_USERNAME || 'artisan', password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE || 'artisan_connect', schema,
      entities: [CompanyInterest, CompanyInterestDelivery, ExternalGroupConnector, ExternalGroupProposal, Opportunity],
      synchronize: false, extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await db.synchronize();
    await db.query('DROP TABLE "company_interest_deliveries"');
    await db.query('DROP TABLE "company_interests"');
    await db.query('CREATE TABLE "users" ("id" uuid PRIMARY KEY)');
    const runner = db.createQueryRunner();
    try { await new CompanyInterest1764300000000().up(runner); } finally { await runner.release(); }
    await db.query('INSERT INTO "users" ("id") VALUES ($1)', [adminId]);
    const connector = await db.getRepository(ExternalGroupConnector).save({
      platform: 'meta', enabled: true, keywords: [], region: null, lastSearchAt: null,
    });
    await db.getRepository(ExternalGroupProposal).save({
      id: sourceId, connectorId: connector.id, platform: 'meta', externalId: 'test',
      name: 'Groupe test', url: 'https://example.test/group', description: null, region: null,
      relevanceScore: 50, reason: 'test', status: 'request_sent', requestMessage: null,
      reviewedBy: null, reviewedAt: null, reviewNotes: null, requestPreparedAt: null, requestSentAt: null,
    });
    await db.getRepository(Opportunity).save({
      id: opportunityId, source: 'manual', externalId: 'test', sourceUrl: 'https://example.test',
      title: 'Avis test', organization: 'Test', location: 'Douala', reference: 'test',
      fingerprint: null, deadline: new Date(Date.now() + 86400000), summary: 'test',
      trades: ['menuiserie'], status: 'published', analysisStatus: 'done',
      analysisError: null, reviewedById: null, publishedAt: new Date(),
    });
    service = new CompanyInterestService(db, new ConfigService({
      COMPANY_INTEREST_EMAIL_ENABLED: 'true', COMPANY_INTEREST_WHATSAPP_ENABLED: 'true',
      COMPANY_INTEREST_WHATSAPP_TEMPLATE: 'test', SMTP_ENABLED: 'true', FRONTEND_URL: 'https://example.test',
    }), whatsapp as never, email as never);
  }, 30000);

  afterAll(async () => {
    if (db?.isInitialized) {
      try { if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`); }
      finally { await db.destroy(); }
    }
  });

  it('requires an active authorized source and independent channel consent', async () => {
    await expect(service.submit({ ...input, whatsappConsent: false, emailConsent: false })).rejects.toThrow('au moins un canal');
    await expect(service.submit({ ...input, sourceProposalId: randomUUID() })).rejects.toThrow('pas actif');
    await expect(service.submit({ ...input, whatsappConsent: false, email: 'bad' })).rejects.toThrow('email invalide');
    await expect(service.submit({ ...input, emailConsent: false, phone: '670000000' })).rejects.toThrow('international invalide');
  });

  it('requires an administrator for listing and sending', async () => {
    const module = await Test.createTestingModule({
      controllers: [CompanyInterestController],
      providers: [
        { provide: CompanyInterestService, useValue: service },
        { provide: DataSource, useValue: db },
        { provide: ConfigService, useValue: new ConfigService({ COMPANY_INTEREST_RATE_LIMIT_SECRET: 'test-secret-with-at-least-32-characters' }) },
        CompanyInterestRateLimitGuard,
      ],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'client' };
      next();
    });

    await app.init();
    try {
      await request(app.getHttpServer()).get('/company-interest/admin').expect(403);
      await request(app.getHttpServer()).get('/company-interest/admin/retention').expect(403);
      await request(app.getHttpServer()).post(`/company-interest/admin/${randomUUID()}/opportunities/${opportunityId}/send`).send({ approved: true, channel: 'email' }).expect(403);
      await request(app.getHttpServer()).get('/company-interest/admin').set('x-test-role', 'admin').expect(200);
    } finally { await app.close(); }
  });

  it('limits public attempts across guard instances without trusting forwarded headers', async () => {
    const config = new ConfigService({ COMPANY_INTEREST_RATE_LIMIT_SECRET: 'different-test-secret-at-least-32-chars' });
    const module = await Test.createTestingModule({
      controllers: [CompanyInterestController],
      providers: [
        { provide: CompanyInterestService, useValue: service },
        { provide: DataSource, useValue: db },
        { provide: ConfigService, useValue: config },
        CompanyInterestRateLimitGuard,
      ],
    }).compile();
    const app = module.createNestApplication();
    await app.init();
    try {
      const attempts = await Promise.all(Array.from({ length: 30 }, (_, i) =>
        request(app.getHttpServer()).post('/company-interest').set('X-Forwarded-For', `192.0.2.${i}`).send({}),
      ));
      expect(attempts.filter((response) => response.status === 400)).toHaveLength(20);
      expect(attempts.filter((response) => response.status === 429)).toHaveLength(10);
      await request(app.getHttpServer()).post('/company-interest/withdraw').set('X-Forwarded-For', '192.0.2.99').send({}).expect(429);
      const rows = await db.query('SELECT "keyHash", "attempts" FROM "company_interest_rate_limits" WHERE "attempts" = 20');
      expect(rows).toHaveLength(1);
      expect(rows[0].keyHash).toMatch(/^[a-f0-9]{64}$/);
      await db.query('INSERT INTO "company_interest_rate_limits" VALUES ($1, $2, $3)', ['expired', 1, 1]);
      await module.get(CompanyInterestRateLimitGuard).cleanExpired();
      expect(await db.query('SELECT 1 FROM "company_interest_rate_limits" WHERE "keyHash" = $1', ['expired'])).toHaveLength(0);
    } finally { await app.close(); }
  });

  it('matches voluntary requests, sends once per approved channel and respects withdrawal', async () => {
    const submitted = await service.submit(input);
    expect(submitted.withdrawalToken).toMatch(/^[a-f0-9]{64}$/);
    const stored = await db.getRepository(CompanyInterest).findOneByOrFail({ id: submitted.id });
    expect(stored).toMatchObject({ phone: '+237670000000', email: input.email, consentVersion: 'company-contact-v1' });
    expect(stored.withdrawalTokenHash).toBeUndefined();
    await expect(service.submit(input)).rejects.toThrow('demande active');
    const interests = await service.list();
    expect(interests[0].matches).toMatchObject([{ id: opportunityId, trades: ['menuiserie'], sameLocation: true }]);
    await expect(service.send(submitted.id, opportunityId, adminId, false, 'email')).rejects.toThrow('validation administrative');
    const attempts = await Promise.allSettled([
      service.send(submitted.id, opportunityId, adminId, true, 'whatsapp'),
      service.send(submitted.id, opportunityId, adminId, true, 'whatsapp'),
    ]);
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    expect(whatsapp.sendCompanyInterestNotification).toHaveBeenCalledOnce();
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).resolves.toMatchObject({ status: 'sent' });
    expect(email.send).toHaveBeenCalledOnce();
    await service.withdraw(submitted.withdrawalToken);
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('retiré');
    expect(email.send).toHaveBeenCalledOnce();
  });

  it('rejects inactive and unmatched notices, absent consent and disabled channels', async () => {
    const submitted = await service.submit({ ...input, email: 'edge@example.test', whatsappConsent: false });
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'whatsapp')).rejects.toThrow('Accord absent');
    const disabled = new CompanyInterestService(db, new ConfigService(), whatsapp as never, email as never);
    await expect(disabled.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('désactivé');
    const opportunities = db.getRepository(Opportunity);
    await opportunities.update(opportunityId, { trades: ['plomberie'] });
    try {
      await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('sans métier commun');
      await opportunities.update(opportunityId, { trades: ['menuiserie'], deadline: new Date(Date.now() - 1000) });
      await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('inactive');
    } finally {
      await opportunities.update(opportunityId, { trades: ['menuiserie'], deadline: new Date(Date.now() + 86400000) });
    }
    await service.withdrawByAdmin(submitted.id, adminId);
    const stored = await db.getRepository(CompanyInterest).findOneByOrFail({ id: submitted.id });
    expect(stored.withdrawnById).toBe(adminId);
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('retiré');
    await db.getRepository(CompanyInterest).update(submitted.id, { withdrawnAt: new Date(Date.now() - 22 * 86400000) });
    await expect(service.retentionOverview()).resolves.toEqual({ due: 1, automaticDeletion: false });
  });

  it('records provider failures and prevents automatic retries', async () => {
    const submitted = await service.submit({ ...input, email: 'failure@example.test', whatsappConsent: false });
    email.send.mockResolvedValueOnce(false);
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).resolves.toMatchObject({ status: 'failed' });
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('déjà été tenté');
    const delivery = await db.getRepository(CompanyInterestDelivery).findOneByOrFail({ interestId: submitted.id });
    expect(delivery.error).toContain('vérifier avant toute relance');
  });

  it('serializes withdrawal and notice changes against an in-flight send', async () => {
    const submitted = await service.submit({ ...input, email: 'concurrent@example.test', whatsappConsent: false });
    let release!: () => void;
    let entered!: () => void;
    const enteredProvider = new Promise<void>((resolve) => { entered = resolve; });
    const provider = new Promise<boolean>((resolve) => { release = () => resolve(true); });
    email.send.mockImplementationOnce(() => { entered(); return provider; });
    const sending = service.send(submitted.id, opportunityId, adminId, true, 'email');
    await enteredProvider;
    let withdrawn = false;
    let archived = false;
    const withdrawal = service.withdraw(submitted.withdrawalToken).then(() => { withdrawn = true; });
    const archive = db.getRepository(Opportunity).update(opportunityId, { status: 'archived' }).then(() => { archived = true; });
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(withdrawn).toBe(false);
      expect(archived).toBe(false);
    } finally {
      release();
      await Promise.all([sending, withdrawal, archive]);
    }
    expect(withdrawn).toBe(true);
    expect(archived).toBe(true);
    await expect(service.send(submitted.id, opportunityId, adminId, true, 'email')).rejects.toThrow('retiré');
  }, 10000);
});
