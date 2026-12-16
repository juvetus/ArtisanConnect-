import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { CompanyAgreementsController } from './company-agreements.controller.js';
import { CompanyAgreementsService } from './company-agreements.service.js';

const validInput = {
  agreementReference: 'Dossier A-01', termsVersion: 'v1', signedOn: '2020-01-01',
  commissionBasisPoints: 1200, confirmed: true,
};

describe('manual company agreements', () => {
  it('allows only administrators to access agreement routes', async () => {
    const service = { list: vi.fn().mockResolvedValue([]) };
    const module = await Test.createTestingModule({
      controllers: [CompanyAgreementsController],
      providers: [{ provide: CompanyAgreementsService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'artisan' };
      next();
    });
    await app.init();
    try {
      const path = '/opportunities/admin/company-prospects/af1c9380-0183-4996-a16d-aa1c365d1d25/agreements';
      await request(app.getHttpServer()).get(path).expect(403);
      await request(app.getHttpServer()).get(path).set('x-test-role', 'admin').expect(200, []);
      expect(service.list).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });

  it('records an explicitly verified signed agreement with the agreed rate and verifier', async () => {
    const agreements = { create: vi.fn((data) => data), save: vi.fn(async (data) => data) };
    const prospects = { findOneBy: vi.fn().mockResolvedValue({ status: 'verified' }) };
    const service = new CompanyAgreementsService(agreements as never, prospects as never);
    await expect(service.create('company-1', 'admin-1', validInput)).resolves.toMatchObject({
      prospectId: 'company-1', verifiedById: 'admin-1', commissionBasisPoints: 1200, signedOn: '2020-01-01',
    });
  });

  it('rejects unverified companies, missing confirmation, invalid dates and rates', async () => {
    const agreements = { create: vi.fn(), save: vi.fn() };
    const prospects = { findOneBy: vi.fn().mockResolvedValue({ status: 'pending' }) };
    const service = new CompanyAgreementsService(agreements as never, prospects as never);
    await expect(service.create('id', 'admin', validInput)).rejects.toBeInstanceOf(BadRequestException);
    prospects.findOneBy.mockResolvedValue({ status: 'verified' });
    for (const input of [
      { ...validInput, confirmed: false },
      { ...validInput, signedOn: '2020-02-30' },
      { ...validInput, signedOn: '2999-01-01' },
      { ...validInput, commissionBasisPoints: 1200.5 },
      { ...validInput, commissionBasisPoints: 10001 },
      { ...validInput, agreementReference: ' ' },
    ]) await expect(service.create('id', 'admin', input)).rejects.toBeInstanceOf(BadRequestException);
    expect(agreements.save).not.toHaveBeenCalled();
  });

  it('reports an existing active agreement without masking other database errors', async () => {
    const agreements = {
      create: vi.fn((data) => data),
      save: vi.fn().mockRejectedValue({ code: '23505', constraint: 'IDX_company_agreements_active_prospect' }),
    };
    const service = new CompanyAgreementsService(agreements as never, { findOneBy: vi.fn().mockResolvedValue({ status: 'verified' }) } as never);
    await expect(service.create('id', 'admin', validInput)).rejects.toBeInstanceOf(ConflictException);
    const error = new Error('Database unavailable');
    agreements.save.mockRejectedValue(error);
    await expect(service.create('id', 'admin', validInput)).rejects.toBe(error);
  });

  it('requires a reason and does not revoke an agreement belonging to another prospect', async () => {
    const agreements = { update: vi.fn().mockResolvedValue({ affected: 0 }), existsBy: vi.fn().mockResolvedValue(false) };
    const service = new CompanyAgreementsService(agreements as never, {} as never);
    await expect(service.revoke('company-1', 'agreement-1', 'admin-1', ' ')).rejects.toBeInstanceOf(BadRequestException);
    expect(agreements.update).not.toHaveBeenCalled();
    await expect(service.revoke('company-1', 'agreement-1', 'admin-1', 'Erreur')).rejects.toBeInstanceOf(NotFoundException);
    expect(agreements.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'agreement-1', prospectId: 'company-1' }),
      expect.objectContaining({ revokedById: 'admin-1', revocationReason: 'Erreur' }),
    );
  });
});
