import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { User } from '../../entities/user.entity.js';
import { OpportunityDisclosuresController } from './opportunity-disclosures.controller.js';
import { OpportunityDisclosuresService } from './opportunity-disclosures.service.js';

function fixture() {
  const agreement = { revokedAt: null as Date | null };
  const notice = { status: 'published', deadline: new Date(Date.now() + 60000) };
  const recipient = { isActive: true, role: 'artisan' };
  const manager = {
    findOne: vi.fn(async (entity) => entity === CompanyAgreement ? agreement : entity === Opportunity ? notice : entity === User ? recipient : null),
    save: vi.fn(async (_entity, value) => value),
  };
  const db = { transaction: vi.fn(async (callback) => callback(manager)) };
  const service = new OpportunityDisclosuresService({} as never, {} as never, db as never);
  return { service, manager, agreement, notice, recipient };
}

describe('opportunity disclosure preparation', () => {
  it('only lets administrators prepare, view, or withdraw disclosures over HTTP', async () => {
    const service = { list: vi.fn().mockResolvedValue([]), create: vi.fn(), revoke: vi.fn() };
    const module = await Test.createTestingModule({
      controllers: [OpportunityDisclosuresController],
      providers: [{ provide: OpportunityDisclosuresService, useValue: service }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'artisan' };
      next();
    });
    await app.init();
    const id = 'af1c9380-0183-4996-a16d-aa1c365d1d25';
    const path = `/opportunities/admin/agreements/${id}/disclosures`;
    try {
      await request(app.getHttpServer()).get(path).expect(403);
      await request(app.getHttpServer()).post(`${path}/${id}/recipients/${id}`).expect(403);
      await request(app.getHttpServer()).post(`${path}/${id}/revoke`).send({ reason: 'test' }).expect(403);
      await request(app.getHttpServer()).get(path).set('x-test-role', 'admin').expect(200, []);
      expect(service.list).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });

  it('records an individual preparation tied to the agreement, active notice, recipient and admin', async () => {
    const { service, manager } = fixture();
    await expect(service.create('agreement', 'notice', 'recipient', 'admin')).resolves.toEqual({
      agreementId: 'agreement', opportunityId: 'notice', recipientId: 'recipient', companyAccountLinkId: null, createdById: 'admin',
    });
    expect(manager.findOne).toHaveBeenCalledWith(CompanyAgreement, expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
  });

  it('rejects revoked agreements, expired or unpublished notices, and inactive or unsupported recipients', async () => {
    const { service, agreement, notice, recipient, manager } = fixture();
    agreement.revokedAt = new Date();
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    agreement.revokedAt = null;
    notice.deadline = new Date(Date.now() - 60000);
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    notice.deadline = new Date(Date.now() + 60000);
    notice.status = 'draft';
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    notice.status = 'published';
    recipient.isActive = false;
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    recipient.isActive = true;
    recipient.role = 'editor';
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects duplicate active preparations without masking unrelated errors', async () => {
    const { service, manager } = fixture();
    manager.save.mockRejectedValueOnce({ code: '23505', constraint: 'IDX_opportunity_disclosures_active' });
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBeInstanceOf(ConflictException);
    const error = new Error('Database unavailable');
    manager.save.mockRejectedValueOnce(error);
    await expect(service.create('a', 'o', 'u', 'admin')).rejects.toBe(error);
  });

  it('records a reason when withdrawing and does not overwrite a prior withdrawal', async () => {
    const repo = { update: vi.fn().mockResolvedValue({ affected: 0 }), existsBy: vi.fn().mockResolvedValue(true) };
    const service = new OpportunityDisclosuresService(repo as never, {} as never, {} as never);
    await expect(service.revoke('a', 'd', 'admin', '')).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.update).not.toHaveBeenCalled();
    await expect(service.revoke('a', 'd', 'admin', 'Erreur')).rejects.toBeInstanceOf(ConflictException);
    expect(repo.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'd', agreementId: 'a' }), expect.objectContaining({ revokedById: 'admin', revocationReason: 'Erreur' }));
  });
});
