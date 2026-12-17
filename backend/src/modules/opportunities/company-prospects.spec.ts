import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AdminGuard } from '../auth/admin.guard.js';
import { CompanyProspectsController } from './company-prospects.controller.js';
import { CompanyProspectsService, matchCompanyOpportunity } from './company-prospects.service.js';
import { CcimaImportService } from './ccima-import.service.js';

describe('company prospects', () => {
  it('only lets administrators access the prospect workflow', () => {
    const guard = new AdminGuard();
    const context = (role: string) => ({ switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }) });
    expect(guard.canActivate(context('admin') as never)).toBe(true);
    expect(() => guard.canActivate(context('editor') as never)).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context('artisan') as never)).toThrow(ForbiddenException);
  });

  it('protects the prospect HTTP routes with the administrator guard', async () => {
    const service = { list: vi.fn().mockResolvedValue([]), revisions: vi.fn().mockResolvedValue([]), update: vi.fn().mockResolvedValue({ id: 'prospect' }), findDuplicates: vi.fn().mockResolvedValue({ items: [], truncated: false }), clearImportedContacts: vi.fn().mockResolvedValue({ cleared: true }) };
    const importer = { import: vi.fn().mockResolvedValue({ found: 0, imported: 0, existing: 0, conflicts: 0 }) };
    const module = await Test.createTestingModule({
      controllers: [CompanyProspectsController],
      providers: [{ provide: CompanyProspectsService, useValue: service }, { provide: CcimaImportService, useValue: importer }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'artisan' };
      next();
    });
    await app.init();
    try {
      await request(app.getHttpServer()).get('/opportunities/admin/company-prospects').expect(403);
      await request(app.getHttpServer()).get('/opportunities/admin/company-prospects').set('x-test-role', 'admin').expect(200, []);
      const id = '11111111-1111-4111-8111-111111111111';
      const path = `/opportunities/admin/company-prospects/${id}`;
      const importPath = '/opportunities/admin/company-prospects/ccima/import';
      await request(app.getHttpServer()).post(importPath).send({ approved: true }).expect(403);
      await request(app.getHttpServer()).post(`${path}/contacts/clear`).expect(403);
      await request(app.getHttpServer()).post(importPath).set('x-test-role', 'admin').send({ approved: false }).expect(400);
      await request(app.getHttpServer()).post(importPath).set('x-test-role', 'admin').send({ approved: true }).expect(201);
      await request(app.getHttpServer()).post(`${path}/contacts/clear`).set('x-test-role', 'admin').expect(201);
      expect(importer.import).toHaveBeenCalledOnce();
      await request(app.getHttpServer()).get(`${path}/revisions`).expect(403);
      await request(app.getHttpServer()).patch(path).send({}).expect(403);
      await request(app.getHttpServer()).post(`${path}/review`).send({ status: 'verified', revision: 0 }).expect(403);
      await request(app.getHttpServer()).post('/opportunities/admin/company-prospects/duplicates/check').send({ name: 'Test' }).expect(403);
      await request(app.getHttpServer()).post('/opportunities/admin/company-prospects/duplicates/check').set('x-test-role', 'admin').send({ name: 'Test' }).expect(201, { items: [], truncated: false });
      await request(app.getHttpServer()).get(`${path}/revisions`).set('x-test-role', 'admin').expect(200, []);
      await request(app.getHttpServer()).patch(path).set('x-test-role', 'admin').send({ revision: 0 }).expect(200);
      expect(service.list).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  });

  it('matches on shared trades and explains an exact normalized location match', () => {
    const prospect = { trades: ['menuiserie', 'electricite'], location: 'Yaoundé' };
    expect(matchCompanyOpportunity(prospect, { trades: ['electricite'], location: 'yaounde' }))
      .toEqual({ trades: ['electricite'], sameLocation: true });
    expect(matchCompanyOpportunity(prospect, { trades: ['plomberie'], location: 'Yaoundé' })).toBeNull();
    expect(matchCompanyOpportunity(prospect, { trades: ['electricite'], location: '' })?.sameLocation).toBe(false);
  });

  it('requires a valid source and at least one supported trade', async () => {
    const repo = { create: vi.fn(), save: vi.fn() };
    const service = new CompanyProspectsService(repo as never, {} as never, {} as never);
    await expect(service.create('admin', { sourceUrl: 'http://example.com', trades: ['menuiserie'] })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create('admin', { sourceUrl: 'https://example.com', trades: [] })).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('uses the Cameroon calendar day to reject future consultation dates', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2024-01-01T23:30:00Z'));
      const repo = { create: vi.fn((value) => value), save: vi.fn(async (value) => value) };
      const service = new CompanyProspectsService(repo as never, {} as never, {} as never);
      const input = { name: 'Test', sourceUrl: 'https://example.test', activity: 'Bois', trades: ['menuiserie'] };
      await expect(service.create('admin', { ...input, sourceObservedOn: '2024-01-02' })).resolves.toMatchObject({ sourceObservedOn: '2024-01-02' });
      await expect(service.create('admin', { ...input, sourceObservedOn: '2024-01-03' })).rejects.toBeInstanceOf(BadRequestException);
    } finally { vi.useRealTimers(); }
  });

  it('rejects duplicate sources instead of creating another prospect', async () => {
    const repo = { create: vi.fn((value) => value), save: vi.fn().mockRejectedValue({ code: '23505' }) };
    const service = new CompanyProspectsService(repo as never, {} as never, {} as never);
    await expect(service.create('admin', {
      name: 'Entreprise', sourceUrl: 'https://example.com', activity: 'Menuiserie', trades: ['menuiserie'],
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires human review before returning matches and queries only active published notices', async () => {
    const prospect = { trades: ['menuiserie'], location: 'Yaoundé', status: 'pending' };
    const prospects = { findOneBy: vi.fn().mockResolvedValue(prospect) };
    const opportunities = { find: vi.fn().mockResolvedValue([{ title: 'Avis', trades: ['menuiserie'], location: 'Yaounde' }]) };
    const service = new CompanyProspectsService(prospects as never, opportunities as never, {} as never);
    await expect(service.matches('id')).rejects.toBeInstanceOf(BadRequestException);
    expect(opportunities.find).not.toHaveBeenCalled();
    prospect.status = 'verified';
    await expect(service.matches('id')).resolves.toMatchObject([{ notice: { title: 'Avis' }, trades: ['menuiserie'], sameLocation: true }]);
    expect(opportunities.find).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'published', deadline: expect.objectContaining({ _type: 'moreThan' }) }),
    }));
  });

  it('does not silently overwrite an earlier review', async () => {
    const prospects = { update: vi.fn().mockResolvedValue({ affected: 0 }), findOneBy: vi.fn().mockResolvedValue({ status: 'verified' }) };
    const service = new CompanyProspectsService(prospects as never, {} as never, {} as never);
    await expect(service.review('id', 'admin', 'verified', 0)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.review('id', 'admin', 'verified', undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires qualification before validating an imported prospect', async () => {
    const prospects = { findOneBy: vi.fn().mockResolvedValue({ ccimaRecordId: 1, trades: [], status: 'pending' }), update: vi.fn() };
    const service = new CompanyProspectsService(prospects as never, {} as never, {} as never);
    await expect(service.review('id', 'admin', 'verified', 0)).rejects.toBeInstanceOf(BadRequestException);
    expect(prospects.update).not.toHaveBeenCalled();
  });
});
