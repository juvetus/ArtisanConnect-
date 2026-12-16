import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { OpportunityContractsAdminController, OpportunityContractsController } from './opportunity-contracts.controller.js';
import { calculateCommissionAmount, OpportunityContractsService } from './opportunity-contracts.service.js';

describe('opportunity contract commission calculation', () => {
  it('calculates at 12 percent with exact cent rounding', () => {
    expect(calculateCommissionAmount('1000.00', 1200)).toBe('120.00');
    expect(calculateCommissionAmount('100.01', 1200)).toBe('12.00');
    expect(calculateCommissionAmount('0.05', 1000)).toBe('0.01');
  });

  it('requires commission allocations to equal the calculated total', async () => {
    const commission = { contractId: 'contract-1', totalAmount: '120.00', status: 'calculated' };
    const manager = {
      findOne: vi.fn().mockResolvedValue(commission),
      save: vi.fn(async (_entity, value) => value),
    };
    const db = { transaction: (callback) => callback(manager) };
    const service = new OpportunityContractsService(db as never, { get: vi.fn().mockReturnValue('true') } as never);

    await expect(service.validateCommission('contract-1', 'admin-1', {
      confirmed: true,
      allocations: [{ party: 'company', recipientId: null, amount: '119.99' }],
    })).rejects.toThrow('La répartition doit couvrir exactement la commission totale');
    expect(manager.save).not.toHaveBeenCalled();

    await expect(service.validateCommission('contract-1', 'admin-1', {
      confirmed: true,
      allocations: [
        { party: 'company', recipientId: null, amount: '60.00' },
        { party: 'artisan', recipientId: null, amount: '60.00' },
      ],
    })).resolves.toMatchObject({ status: 'validated', allocations: expect.any(Array) });
  });

  it('prevents a payment from exceeding the commission or being recorded twice', async () => {
    const commission = { contractId: 'contract-1', totalAmount: '120.00', status: 'validated', paidAt: null };
    const manager = {
      findOne: vi.fn().mockResolvedValue(commission),
      save: vi.fn(async (_entity, value) => value),
    };
    const db = { transaction: (callback) => callback(manager) };
    const service = new OpportunityContractsService(db as never, { get: vi.fn().mockReturnValue('true') } as never);

    await expect(service.payCommission('contract-1', 'admin-1', {
      amount: '120.01', paymentReference: 'PAY-1',
    })).rejects.toThrow('Le paiement doit couvrir exactement la commission validée');
    expect(manager.save).not.toHaveBeenCalled();

    await expect(service.payCommission('contract-1', 'admin-1', {
      amount: '120.00', paymentReference: 'PAY-1',
    })).resolves.toMatchObject({ status: 'paid', paidAmount: '120.00' });
    await expect(service.payCommission('contract-1', 'admin-1', {
      amount: '120.00', paymentReference: 'PAY-2',
    })).rejects.toThrow('Seule une commission validée peut être payée');
  });

  it('allows cancelling or disputing an unvalidated commission without inventing validation metadata', async () => {
    const makeService = () => {
      const commission = { contractId: 'contract-1', status: 'calculated', validatedAt: null, validatedById: null };
      const manager = {
        findOne: vi.fn().mockResolvedValue(commission),
        save: vi.fn(async (_entity, value) => value),
      };
      const db = { transaction: (callback) => callback(manager) };
      return { commission, service: new OpportunityContractsService(db as never, { get: vi.fn().mockReturnValue('true') } as never) };
    };

    const cancelled = makeService();
    await expect(cancelled.service.cancelCommission('contract-1', 'admin-1', { reason: 'Wrong contract' }))
      .resolves.toMatchObject({ status: 'cancelled', validatedAt: null, validatedById: null });

    const disputed = makeService();
    await expect(disputed.service.disputeCommission('contract-1', 'admin-1', { reason: 'Amount under review' }))
      .resolves.toMatchObject({ status: 'disputed', validatedAt: null, validatedById: null });
  });
});

describe('opportunity contract routes', () => {
  it('requires authentication, restricts administration and takes the party identity from the token', async () => {
    const service = {
      listAdmin: vi.fn().mockResolvedValue([]), groups: vi.fn().mockResolvedValue([]),
      findDuplicates: vi.fn().mockResolvedValue({ items: [], truncated: false }),
      create: vi.fn().mockResolvedValue({ id: 'contract' }), review: vi.fn().mockResolvedValue({ id: 'contract' }), invalidate: vi.fn().mockResolvedValue({ id: 'contract' }),
      listMine: vi.fn().mockResolvedValue([]), confirm: vi.fn().mockResolvedValue({ id: 'contract' }),
    };
    const module = await Test.createTestingModule({
      controllers: [OpportunityContractsAdminController, OpportunityContractsController],
      providers: [{ provide: OpportunityContractsService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    const jwt = new JwtService({ secret: 'test-secret' });
    app.useGlobalGuards(new JwtAuthGuard(jwt, app.get(Reflector)));
    await app.init();
    const id = '11111111-1111-4111-8111-111111111111';
    const adminUrl = `/opportunities/admin/company-prospects/${id}/agreements/${id}/contracts`;
    const duplicatesUrl = `/opportunities/admin/company-prospects/${id}/contracts/duplicates/check`;
    const token = jwt.sign({ sub: 'participant', role: 'artisan' });
    const admin = jwt.sign({ sub: 'admin', role: 'admin' });
    try {
      await request(app.getHttpServer()).get('/opportunities/contracts').expect(401);
      await request(app.getHttpServer()).post(`/opportunities/contracts/${id}/confirm`).send({ confirmed: true }).expect(401);
      await request(app.getHttpServer()).get(adminUrl).set('Authorization', `Bearer ${token}`).expect(403);
      await request(app.getHttpServer()).post(adminUrl).set('Authorization', `Bearer ${token}`).send({}).expect(403);
      await request(app.getHttpServer()).post(`${adminUrl}/${id}/review`).set('Authorization', `Bearer ${token}`).send({ decision: 'validate' }).expect(403);
      await request(app.getHttpServer()).post(`${adminUrl}/${id}/invalidate`).send({ reason: 'Correction', confirmed: true }).expect(401);
      await request(app.getHttpServer()).post(duplicatesUrl).send({ reference: 'Test' }).expect(401);
      for (const role of ['artisan', 'company', 'editor', 'viewer']) {
        const restricted = jwt.sign({ sub: 'participant', role });
        await request(app.getHttpServer()).post(duplicatesUrl).set('Authorization', `Bearer ${restricted}`).send({ reference: 'Test' }).expect(403);
        await request(app.getHttpServer()).post(`${adminUrl}/${id}/invalidate`).set('Authorization', `Bearer ${restricted}`).send({ reason: 'Correction', confirmed: true }).expect(403);
      }
      await request(app.getHttpServer()).post(duplicatesUrl).set('Authorization', `Bearer ${admin}`).send([]).expect(400);
      await request(app.getHttpServer()).post(duplicatesUrl).set('Authorization', `Bearer ${admin}`).send({ reference: 'Test' }).expect(201, { items: [], truncated: false });
      expect(service.findDuplicates).toHaveBeenCalledWith(id, { reference: 'Test' });
      await request(app.getHttpServer()).get(adminUrl).set('Authorization', `Bearer ${admin}`).expect(200, []);
      await request(app.getHttpServer()).post(`${adminUrl}/${id}/invalidate`).set('Authorization', `Bearer ${admin}`).send([]).expect(400);
      await request(app.getHttpServer()).post(`${adminUrl}/${id}/invalidate`).set('Authorization', `Bearer ${admin}`).send({ reason: 'Correction', confirmed: true, adminId: 'other' }).expect(201);
      expect(service.invalidate).toHaveBeenCalledWith(id, id, id, 'admin', { reason: 'Correction', confirmed: true, adminId: 'other' });
      await request(app.getHttpServer()).post(`/opportunities/contracts/${id}/confirm?userId=other`).set('Authorization', `Bearer ${token}`).send({ confirmed: true }).expect(201);
      expect(service.confirm).toHaveBeenCalledWith(id, 'participant', { confirmed: true });
      await request(app.getHttpServer()).post(`/opportunities/contracts/${id}/confirm`).set('Authorization', `Bearer ${token}`).send([]).expect(400);
      await request(app.getHttpServer()).post('/opportunities/contracts/invalid/confirm').set('Authorization', `Bearer ${token}`).send({ confirmed: true }).expect(400);
    } finally { await app.close(); }
  });
});
