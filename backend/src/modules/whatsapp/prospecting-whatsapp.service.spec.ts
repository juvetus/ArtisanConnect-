import 'reflect-metadata';
import { createHmac, randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, type INestApplication, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { ArtisanSourceLeads1764600000000 } from '../../database/migrations/1764600000000-artisan-source-leads.js';
import { ProspectingWhatsAppMessages1764700000000 } from '../../database/migrations/1764700000000-prospecting-whatsapp-messages.js';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { OpportunitiesController } from '../opportunities/opportunities.controller.js';
import { OpportunityAlertsService } from '../opportunities/opportunity-alerts.service.js';
import { OpportunitiesService } from '../opportunities/opportunities.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ProspectingWhatsAppController } from './prospecting-whatsapp.controller.js';
import { classifyProspectingReply, ProspectingWhatsAppService } from './prospecting-whatsapp.service.js';
import { WhatsAppService } from './whatsapp.service.js';

const adminId = '11111111-1111-4111-8111-111111111111';
const jwt = new JwtService({ secret: 'integration-jwt-secret' });
const adminAuthorization = `Bearer ${jwt.sign({ sub: adminId, role: 'admin' })}`;
const artisanAuthorization = `Bearer ${jwt.sign({ sub: adminId, role: 'artisan' })}`;
const config = new ConfigService({
  PROSPECTING_WHATSAPP_ENABLED: 'true', WHATSAPP_PHONE_NUMBER_ID: 'business-test',
  WHATSAPP_APP_SECRET: 'test-secret', WHATSAPP_VERIFY_TOKEN: 'verify-test', WHATSAPP_ACCESS_TOKEN: 'test-token',
  FRONTEND_URL: 'https://example.test',
});

function payload(id: string, from: string, text: string, timestamp = Math.floor(Date.now() / 1000)) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ field: 'messages', value: {
      metadata: { phone_number_id: 'business-test' },
      messages: [{ id, from, type: 'text', timestamp: String(timestamp), text: { body: text } }],
    } }] }],
  };
}

function signature(body: unknown) {
  return `sha256=${createHmac('sha256', 'test-secret').update(JSON.stringify(body)).digest('hex')}`;
}

describe('prospecting WhatsApp policy', () => {
  it('only classifies clear replies; ambiguous messages require review', () => {
    expect(classifyProspectingReply('Oui, merci !')).toBe('interested');
    expect(classifyProspectingReply('STOP')).toBe('declined');
    expect(classifyProspectingReply('Non merci')).toBe('declined');
    expect(classifyProspectingReply('Oui, mais combien cela coûte ?')).toBe('other');
    expect(classifyProspectingReply(null)).toBe('other');
  });

  it('verifies subscription tokens and signed webhooks even when disabled', async () => {
    const disabled = new ConfigService({ WHATSAPP_VERIFY_TOKEN: 'verify-test', WHATSAPP_APP_SECRET: 'test-secret' });
    const service = new ProspectingWhatsAppService({} as never, {} as never, disabled, new WhatsAppService(disabled));
    expect(service.verifySubscription('subscribe', 'verify-test', 'challenge')).toBe('challenge');
    expect(() => service.verifySubscription('subscribe', 'wrong', 'challenge')).toThrow(ForbiddenException);
    await expect(service.receive(payload('x', '237699000001', 'oui'), {}, Buffer.from('{}'))).rejects.toBeInstanceOf(UnauthorizedException);
    const body = payload('x', '237699000001', 'oui');
    await expect(service.receive(body, { 'x-hub-signature-256': signature(body) }, Buffer.from(JSON.stringify(body)))).resolves.toBeUndefined();
  });
});

const schema = `prospect_wa_test_${randomUUID().replaceAll('-', '')}`;
describe.skipIf(process.env.PROSPECTING_WHATSAPP_INTEGRATION !== 'true')('prospecting WhatsApp on isolated PostgreSQL', () => {
  let db: DataSource;
  let app: INestApplication;
  let prospecting: ProspectingWhatsAppService;
  let leadA: ArtisanSourceLead;
  let leadB: ArtisanSourceLead;
  let created = false;
  const alerts = { handleWhatsAppWebhook: vi.fn(async (_body: unknown, _headers: unknown, _rawBody?: Buffer) => ({ success: true, updated: 1 })) };

  beforeAll(async () => {
    if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_DATABASE !== 'prospecting_test') throw new Error('Tests require the isolated local prospecting_test database');
    db = new DataSource({
      type: 'postgres', host: '127.0.0.1', port: Number(process.env.DB_PORT), username: 'postgres',
      password: process.env.DB_PASSWORD, database: 'prospecting_test', schema,
      entities: [ArtisanSourceLead, ProspectingWhatsAppMessage], synchronize: false,
      extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    const runner = db.createQueryRunner();
    try {
      await new ArtisanSourceLeads1764600000000().up(runner);
      await new ProspectingWhatsAppMessages1764700000000().up(runner);
    } finally { await runner.release(); }
    const leads = db.getRepository(ArtisanSourceLead);
    leadA = await leads.save(leads.create({ source: 'minpmeesa', sourceKey: '1', kind: 'village', sourceUrl: 'https://example.test/', name: 'Village A', location: 'Douala', activity: '', contactPhone: '699000001 674000002', createdById: adminId }));
    leadB = await leads.save(leads.create({ source: 'sigemib', sourceKey: '2', kind: 'artisan', sourceUrl: 'https://example.test/', name: 'Artisan B', location: 'Douala', activity: '', contactPhone: '+237 699 000 001', createdById: adminId }));
    await leads.save(leads.create({ source: 'sigemib', sourceKey: '3', kind: 'artisan', sourceUrl: 'https://example.test/', name: 'Foreign contact', location: '', activity: '', contactPhone: '+33 699000001', createdById: adminId }));
    const module = await Test.createTestingModule({
      controllers: [OpportunitiesController, ProspectingWhatsAppController],
      providers: [
        ProspectingWhatsAppService, WhatsAppService,
        { provide: ConfigService, useValue: config },
        { provide: getRepositoryToken(ProspectingWhatsAppMessage), useValue: db.getRepository(ProspectingWhatsAppMessage) },
        { provide: getRepositoryToken(ArtisanSourceLead), useValue: leads },
        { provide: OpportunitiesService, useValue: {} },
        { provide: OpportunityAlertsService, useValue: alerts },
      ],
    }).compile();
    prospecting = module.get(ProspectingWhatsAppService);
    app = module.createNestApplication({ rawBody: true });
    app.useGlobalGuards(new JwtAuthGuard(jwt, app.get(Reflector)));
    await app.init();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (app) await app.close();
    if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    if (db?.isInitialized) await db.destroy();
  });

  it('verifies the webhook, deduplicates messages and queues ambiguous and unknown senders', async () => {
    await request(app.getHttpServer()).get('/opportunities/whatsapp/webhook').query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-test', 'hub.challenge': 'abc' }).expect(200, 'abc');
    await request(app.getHttpServer()).get('/opportunities/whatsapp/webhook').query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': 'abc' }).expect(403);
    const body = payload('message-1', '237699000001', 'Oui, merci');
    const url = '/opportunities/whatsapp/webhook';
    await request(app.getHttpServer()).post(url).send(body).expect(401);
    await request(app.getHttpServer()).post(url).set('x-hub-signature-256', signature(body)).send(body).expect(200);
    await request(app.getHttpServer()).post(url).set('x-hub-signature-256', signature(body)).send(body).expect(200);
    const unknown = payload('message-unknown', '237699000099', 'Bonjour');
    await request(app.getHttpServer()).post(url).set('x-hub-signature-256', signature(unknown)).send(unknown).expect(200);
    await request(app.getHttpServer()).get('/admin/prospecting-whatsapp').expect(401);
    await request(app.getHttpServer()).get('/admin/prospecting-whatsapp').set('Authorization', artisanAuthorization).expect(403);
    const inbox = await request(app.getHttpServer()).get('/admin/prospecting-whatsapp').set('Authorization', adminAuthorization).expect(200);
    expect(inbox.body.count).toBe(2);
    const matched = inbox.body.items.find((item: { senderId: string }) => item.senderId === '237699000001');
    expect(matched).toMatchObject({ classification: 'interested', sourceLeadId: null, replyStatus: 'none' });
    expect(matched.candidates.map((candidate: { id: string }) => candidate.id).sort()).toEqual([leadA.id, leadB.id].sort());
    expect(inbox.body.items.find((item: { senderId: string }) => item.senderId === '237699000099').candidates).toEqual([]);
    expect(inbox.body.registrationUrl).toBe('https://example.test/register?role=artisan');
  });

  it('requires explicit association and approval, prevents duplicate sends and blocks refusals', async () => {
    const repo = db.getRepository(ProspectingWhatsAppMessage);
    const message = await repo.findOneByOrFail({ providerMessageId: 'message-1' });
    const base = `/admin/prospecting-whatsapp/${message.id}`;
    await request(app.getHttpServer()).post(`${base}/associate`).send({ leadId: leadA.id }).expect(401);
    await request(app.getHttpServer()).post(`${base}/reply`).set('Authorization', artisanAuthorization).send({ text: 'Bonjour', approved: true }).expect(403);
    await request(app.getHttpServer()).post(`${base}/associate`).set('Authorization', adminAuthorization).send({ leadId: 'bad' }).expect(400);
    await request(app.getHttpServer()).post(`${base}/reply`).set('Authorization', adminAuthorization).send({ text: 'Bonjour', approved: true }).expect(409);
    await request(app.getHttpServer()).post(`${base}/associate`).set('Authorization', adminAuthorization).send({ leadId: leadA.id }).expect(201);
    await request(app.getHttpServer()).post(`${base}/reply`).set('Authorization', adminAuthorization).send({ text: 'Bonjour', approved: false }).expect(400);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messages: [{ id: 'provider-reply' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const replies = await Promise.all([
      request(app.getHttpServer()).post(`${base}/reply`).set('Authorization', adminAuthorization).send({ text: 'Bonjour', approved: true }),
      request(app.getHttpServer()).post(`${base}/reply`).set('Authorization', adminAuthorization).send({ text: 'Bonjour', approved: true }),
    ]);
    expect(replies.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await repo.findOneByOrFail({ id: message.id })).toMatchObject({ replyStatus: 'submitted', replyProviderId: 'provider-reply', replyApprovedById: adminId });

    const refusal = payload('message-stop', '237699000001', 'STOP');
    await request(app.getHttpServer()).post('/opportunities/whatsapp/webhook').set('x-hub-signature-256', signature(refusal)).send(refusal).expect(200);
    const later = payload('message-later', '237699000001', 'Oui');
    await request(app.getHttpServer()).post('/opportunities/whatsapp/webhook').set('x-hub-signature-256', signature(later)).send(later).expect(200);
    const next = await repo.findOneByOrFail({ providerMessageId: 'message-later' });
    await prospecting.associate(next.id, leadA.id, adminId);
    await expect(prospecting.reply(next.id, adminId, { text: 'Bonjour', approved: true })).rejects.toThrow('refusé');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('handles a mixed message and delivery-status event, without downloading media', async () => {
    const body = {
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ field: 'messages', value: {
        metadata: { phone_number_id: 'business-test' },
        messages: [{ id: 'media-message', from: '237699000099', type: 'image', timestamp: String(Math.floor(Date.now() / 1000)), image: { id: 'media-id' } }],
        statuses: [{ id: 'existing-delivery', status: 'delivered' }],
      } }] }],
    };
    const previousCalls = alerts.handleWhatsAppWebhook.mock.calls.length;
    await request(app.getHttpServer()).post('/opportunities/whatsapp/webhook').set('x-hub-signature-256', signature(body)).send(body).expect(200);
    expect(alerts.handleWhatsAppWebhook).toHaveBeenCalledTimes(previousCalls + 1);
    expect(alerts.handleWhatsAppWebhook.mock.calls.at(-1)?.[0]).toEqual(body);
    expect(await db.getRepository(ProspectingWhatsAppMessage).findOneByOrFail({ providerMessageId: 'media-message' }))
      .toMatchObject({ messageType: 'image', text: null, classification: 'other' });
  });

  it('marks an interrupted or failed send uncertain without retrying', async () => {
    const repo = db.getRepository(ProspectingWhatsAppMessage);
    const body = payload('network-message', '237674000002', 'Oui');
    await request(app.getHttpServer()).post('/opportunities/whatsapp/webhook').set('x-hub-signature-256', signature(body)).send(body).expect(200);
    const message = await repo.findOneByOrFail({ providerMessageId: 'network-message' });
    await prospecting.associate(message.id, leadA.id, adminId);
    const fetchMock = vi.fn().mockRejectedValue(new Error('network error'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(prospecting.reply(message.id, adminId, { text: 'Bonjour', approved: true })).rejects.toThrow('incertain');
    expect(await repo.findOneByOrFail({ id: message.id })).toMatchObject({ replyStatus: 'uncertain' });
    await expect(prospecting.reply(message.id, adminId, { text: 'Bonjour', approved: true })).rejects.toThrow('déjà envoyé');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await repo.update({ id: message.id }, { replyStatus: 'sending', replyApprovedAt: new Date(Date.now() - 3 * 60 * 1000) });
    await prospecting.markInterruptedReplies();
    expect(await repo.findOneByOrFail({ id: message.id })).toMatchObject({ replyStatus: 'uncertain' });
  });

  it('blocks expired or cleared contacts and purges records after 365 days', async () => {
    const repo = db.getRepository(ProspectingWhatsAppMessage);
    const old = payload('message-old', '237674000002', 'Oui', Math.floor(Date.now() / 1000) - 25 * 60 * 60);
    await request(app.getHttpServer()).post('/opportunities/whatsapp/webhook').set('x-hub-signature-256', signature(old)).send(old).expect(200);
    const message = await repo.findOneByOrFail({ providerMessageId: 'message-old' });
    await prospecting.associate(message.id, leadA.id, adminId);
    await expect(prospecting.reply(message.id, adminId, { text: 'Bonjour', approved: true })).rejects.toThrow('24 heures');
    await db.getRepository(ArtisanSourceLead).update({ id: leadA.id }, { contactPhone: null, contactClearedAt: new Date() });
    await expect(prospecting.reply(message.id, adminId, { text: 'Bonjour', approved: true })).rejects.toThrow('supprimées ou modifiées');
    await repo.update({ id: message.id }, { createdAt: new Date(Date.now() - 366 * 86400000) });
    await prospecting.purgeExpired();
    expect(await repo.findOneBy({ id: message.id })).toBeNull();
  });

  it('ignores a different business number without persisting a message', async () => {
    const body = payload('wrong-business', '237699000001', 'Oui');
    body.entry[0].changes[0].value.metadata.phone_number_id = 'other-business';
    await expect(prospecting.receive(body, { 'x-hub-signature-256': signature(body) }, Buffer.from(JSON.stringify(body)))).resolves.toBeUndefined();
    expect(await db.getRepository(ProspectingWhatsAppMessage).findOneBy({ providerMessageId: 'wrong-business' })).toBeNull();
    body.entry[0].changes[0].value.metadata.phone_number_id = '';
    await expect(prospecting.receive(body, { 'x-hub-signature-256': signature(body) }, Buffer.from(JSON.stringify(body)))).rejects.toBeInstanceOf(BadRequestException);
  });
});
