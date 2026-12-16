import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { CompanyAccountsController } from './company-accounts.controller.js';
import { CompanyAccountsService } from './company-accounts.service.js';
import { CompanyProfileController } from './company-profile.controller.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { CompanyFollowedOpportunitiesService } from './company-followed-opportunities.service.js';

describe('company representative linking', () => {
  it('allows only administrators to view and link representatives', async () => {
    const service = { list: vi.fn().mockResolvedValue([]), link: vi.fn() };
    const module = await Test.createTestingModule({
      controllers: [CompanyAccountsController],
      providers: [{ provide: CompanyAccountsService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'company' };
      next();
    });
    await app.init();
    const id = 'af1c9380-0183-4996-a16d-aa1c365d1d25';
    const path = `/opportunities/admin/company-prospects/${id}/accounts`;
    try {
      await request(app.getHttpServer()).get(path).expect(403);
      await request(app.getHttpServer()).post(`${path}/${id}`).send({ confirmed: true, evidenceReference: 'test' }).expect(403);
      await request(app.getHttpServer()).get(path).set('x-test-role', 'admin').expect(200, []);
      expect(service.list).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });

  it('requires explicit verification and an evidence reference', async () => {
    const db = { transaction: vi.fn() };
    const service = new CompanyAccountsService({} as never, {} as never, db as never);
    await expect(service.link('p', 'u', 'a', { evidenceReference: 'document' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.link('p', 'u', 'a', { confirmed: true, evidenceReference: ' ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('requires authentication and uses the token identity for the representative profile', async () => {
    const accounts = { myCompanies: vi.fn().mockResolvedValue([]) };
    const followed = { list: vi.fn().mockResolvedValue([]), follow: vi.fn().mockResolvedValue({ id: 'follow-up' }), declare: vi.fn().mockResolvedValue({ id: 'declaration' }) };
    const module = await Test.createTestingModule({
      controllers: [CompanyProfileController],
      providers: [{ provide: CompanyAccountsService, useValue: accounts }, { provide: CompanyFollowedOpportunitiesService, useValue: followed }],
    }).compile();
    const app = module.createNestApplication();
    const jwt = new JwtService({ secret: 'test-secret' });
    app.useGlobalGuards(new JwtAuthGuard(jwt, app.get(Reflector)));
    await app.init();
    try {
      await request(app.getHttpServer()).get('/opportunities/company/companies').expect(401);
      const token = jwt.sign({ sub: 'representative-1', role: 'company' });
      await request(app.getHttpServer()).get('/opportunities/company/companies?userId=other-user')
        .set('Authorization', `Bearer ${token}`).expect(200, []);
      expect(accounts.myCompanies).toHaveBeenCalledWith('representative-1');
      const id = '11111111-1111-4111-8111-111111111111';
      await request(app.getHttpServer()).get('/opportunities/company/follow-ups').expect(401);
      await request(app.getHttpServer()).get('/opportunities/company/follow-ups?userId=other-user')
        .set('Authorization', `Bearer ${token}`).expect(200, []);
      await request(app.getHttpServer()).post(`/opportunities/company/companies/${id}/follow-ups/${id}?userId=other-user`)
        .set('Authorization', `Bearer ${token}`).expect(201);
      const declarationUrl = `/opportunities/company/companies/${id}/follow-ups/${id}/declarations`;
      await request(app.getHttpServer()).post(declarationUrl).send({ type: 'result', details: 'Test' }).expect(401);
      await request(app.getHttpServer()).post(`${declarationUrl}?userId=other-user`)
        .set('Authorization', `Bearer ${token}`).send({ type: 'result', details: 'Test' }).expect(201);
      expect(followed.list).toHaveBeenCalledWith('representative-1');
      expect(followed.follow).toHaveBeenCalledWith('representative-1', id, id);
      expect(followed.declare).toHaveBeenCalledWith('representative-1', id, id, { type: 'result', details: 'Test' });
    } finally { await app.close(); }
  });
});
