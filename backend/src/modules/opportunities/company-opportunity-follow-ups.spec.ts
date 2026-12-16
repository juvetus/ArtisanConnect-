import { describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { CompanyOpportunityFollowUpsController } from './company-opportunity-follow-ups.controller.js';
import { CompanyOpportunityFollowUpsService } from './company-opportunity-follow-ups.service.js';

describe('company opportunity follow-up routes', () => {
  it('only allows administrators to read or record follow-ups and events', async () => {
    const service = { list: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 'follow-up' }), addEvent: vi.fn().mockResolvedValue({ id: 'event' }) };
    const module = await Test.createTestingModule({
      controllers: [CompanyOpportunityFollowUpsController],
      providers: [{ provide: CompanyOpportunityFollowUpsService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { id: string; role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { id: 'admin-id', role: req.headers['x-test-role'] ?? 'company' };
      next();
    });
    await app.init();
    const id = '11111111-1111-4111-8111-111111111111';
    const base = `/opportunities/admin/company-prospects/${id}/follow-ups`;
    try {
      for (const role of ['company', 'artisan', 'editor', 'viewer']) {
        await request(app.getHttpServer()).get(base).set('x-test-role', role).expect(403);
        await request(app.getHttpServer()).post(`${base}/notices/${id}`).set('x-test-role', role).expect(403);
        await request(app.getHttpServer()).post(`${base}/${id}/events`).set('x-test-role', role).send({ type: 'note', details: 'Test' }).expect(403);
      }
      await request(app.getHttpServer()).get(base).set('x-test-role', 'admin').expect(200, []);
      await request(app.getHttpServer()).post(`${base}/notices/${id}`).set('x-test-role', 'admin').expect(201);
      await request(app.getHttpServer()).post(`${base}/${id}/events`).set('x-test-role', 'admin').send({ type: 'note', details: 'Test' }).expect(201);
      expect(service.addEvent).toHaveBeenCalledWith(id, id, 'admin-id', { type: 'note', details: 'Test' });
    } finally {
      await app.close();
    }
  });
});
