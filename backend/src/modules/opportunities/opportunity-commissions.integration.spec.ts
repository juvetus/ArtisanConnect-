import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import * as entities from '../../entities/index.js';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../../entities/company-opportunity-follow-up.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { OpportunityContract } from '../../entities/opportunity-contract.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { OpportunityCommission } from '../../entities/opportunity-commission.entity.js';
import { OPPORTUNITY_ENTITIES } from '../../entities/opportunity.entity.js';
import { OpportunityCommissions1763900000000 } from '../../database/migrations/1763900000000-opportunity-commissions.js';
import { OpportunityContractsService } from './opportunity-contracts.service.js';

const enabled = process.env.OPPORTUNITY_INTEGRATION === 'true';
const schema = `commission_test_${randomUUID().replaceAll('-', '')}`;

describe.skipIf(!enabled)('Opportunity commissions on isolated local PostgreSQL schema', () => {
  let db: DataSource;
  let service: OpportunityContractsService;

  beforeAll(async () => {
    const host = process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('Integration tests require a local database');
    db = new DataSource({
      type: 'postgres',
      host,
      port: Number(process.env.DB_PORT || 5432),
      username: process.env.DB_USERNAME || 'artisan',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE || 'artisan_connect',
      schema,
      entities: [
        ...Object.values(entities),
        ...OPPORTUNITY_ENTITIES,
        CompanyProspect,
        CompanyAgreement,
        OpportunityDisclosure,
        CompanyAccountLink,
        CompanyOpportunityFollowUp,
        CompanyOpportunityFollowUpEvent,
        OpportunityContract,
        OpportunityCommission,
      ],
      synchronize: false,
      extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    await db.synchronize();
    await db.query('DROP TABLE "opportunity_commissions"');
    const runner = db.createQueryRunner();
    try { await new OpportunityCommissions1763900000000().up(runner); }
    finally { await runner.release(); }
    service = new OpportunityContractsService(db, new ConfigService({ OPPORTUNITY_DISCLOSURE_ENFORCED: 'true' }));
  }, 60000);

  afterAll(async () => {
    if (db?.isInitialized) {
      try { await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
      finally { await db.destroy(); }
    }
  });

  async function createContract() {
    const users = db.getRepository(entities.User);
    const admin = await users.save(users.create({
      email: `admin-${randomUUID()}@example.test`, passwordHash: 'integration-test', role: 'admin',
      name: 'Admin integration', isActive: true,
    }));
    const company = await users.save(users.create({
      email: `company-${randomUUID()}@example.test`, passwordHash: 'integration-test', role: 'company',
      name: 'Entreprise integration', isActive: true,
    }));
    const artisan = await users.save(users.create({
      email: `artisan-${randomUUID()}@example.test`, passwordHash: 'integration-test', role: 'artisan',
      name: 'Artisan integration', isActive: true,
    }));
    const prospect = await db.getRepository(CompanyProspect).save({
      name: 'Entreprise test', sourceUrl: `https://example.test/${randomUUID()}`,
      activity: 'Test', location: 'Yaoundé', trades: [], status: 'verified', createdById: admin.id,
    });
    const agreement = await db.getRepository(CompanyAgreement).save({
      prospectId: prospect.id, agreementReference: `Agreement-${randomUUID()}`, termsVersion: 'v1',
      signedOn: '2026-01-01', commissionBasisPoints: 1200, verifiedById: admin.id,
    });
    const followUp = await db.getRepository(CompanyOpportunityFollowUp).save({
      prospectId: prospect.id, opportunityId: randomUUID(), createdById: admin.id,
    });
    const contract = await db.getRepository(OpportunityContract).save({
      followUpId: followUp.id, agreementId: agreement.id, artisanId: artisan.id, groupId: null,
      reference: `Contract-${randomUUID()}`, amountExcludingTax: '1000.00', currency: 'XAF',
      status: 'pending', createdById: admin.id, companyConfirmedById: company.id,
      companyConfirmedAt: new Date(), artisanConfirmedAt: new Date(),
    });
    return { admin, prospect, agreement, contract };
  }

  it('applies the commission migration and persists the calculation, allocation and payment lifecycle', async () => {
    const { admin, prospect, agreement, contract } = await createContract();

    await service.review(prospect.id, agreement.id, contract.id, admin.id, { decision: 'validate', confirmed: true });

    const commission = await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: contract.id });
    expect(commission).toMatchObject({
      currency: 'XAF', contractAmountExcludingTax: '1000.00', basisPoints: 1200,
      totalAmount: '120.00', status: 'calculated',
    });

    await expect(service.validateCommission(contract.id, admin.id, {
      confirmed: true, allocations: [{ party: 'company', recipientId: null, amount: '119.99' }],
    })).rejects.toThrow('La répartition doit couvrir exactement la commission totale');

    await service.validateCommission(contract.id, admin.id, {
      confirmed: true,
      allocations: [
        { party: 'company', recipientId: null, amount: '70.00' },
        { party: 'artisan', recipientId: null, amount: '50.00' },
      ],
    });
    await service.payCommission(contract.id, admin.id, { amount: '120.00', paymentReference: 'PAY-TEST-1' });

    await expect(service.payCommission(contract.id, admin.id, {
      amount: '120.00', paymentReference: 'PAY-TEST-2',
    })).rejects.toThrow('Seule une commission validée peut être payée');

    const paid = await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: contract.id });
    expect(paid).toMatchObject({
      status: 'paid', paidAmount: '120.00', paymentReference: 'PAY-TEST-1',
      allocations: [
        { party: 'company', amount: '70.00' },
        { party: 'artisan', amount: '50.00' },
      ],
    });
  });

  it('does not create a commission for a rejected contract and enforces one commission per contract', async () => {
    const { admin, prospect, agreement, contract } = await createContract();
    await service.review(prospect.id, agreement.id, contract.id, admin.id, {
      decision: 'reject', reason: 'Signed contract not verified',
    });
    expect(await db.getRepository(OpportunityCommission).findOneBy({ contractId: contract.id })).toBeNull();

    const second = await createContract();
    await service.review(second.prospect.id, second.agreement.id, second.contract.id, second.admin.id, { decision: 'validate', confirmed: true });
    const commission = await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: second.contract.id });
    await expect(db.query(`
      INSERT INTO "opportunity_commissions"
        ("contractId", "currency", "contractAmountExcludingTax", "basisPoints", "totalAmount", "calculatedById")
      VALUES ($1, 'XAF', 1000.00, 1200, 120.00, $2)
    `, [second.contract.id, second.admin.id])).rejects.toMatchObject({ code: '23505' });
    expect(commission.status).toBe('calculated');
  });

  it('cancels an unpaid commission when its contract is invalidated and prevents its reuse', async () => {
    const { admin, prospect, agreement, contract } = await createContract();
    await service.review(prospect.id, agreement.id, contract.id, admin.id, { decision: 'validate', confirmed: true });
    await service.validateCommission(contract.id, admin.id, {
      confirmed: true, allocations: [{ party: 'artisan', recipientId: null, amount: '120.00' }],
    });

    await service.invalidate(prospect.id, agreement.id, contract.id, admin.id, { confirmed: true, reason: 'Contrat erroné' });

    expect(await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: contract.id }))
      .toMatchObject({ status: 'cancelled', correctedById: admin.id, correctionReason: 'Contrat erroné' });
    await expect(service.payCommission(contract.id, admin.id, { amount: '120.00', paymentReference: 'PAY-TEST' })).rejects.toThrow();
    await expect(service.correctCommission(contract.id, admin.id, { totalAmount: '120.00', reason: 'Test' })).rejects.toThrow();
  });

  it('prevents invalidating a contract with a paid commission', async () => {
    const { admin, prospect, agreement, contract } = await createContract();
    await service.review(prospect.id, agreement.id, contract.id, admin.id, { decision: 'validate', confirmed: true });
    await service.validateCommission(contract.id, admin.id, {
      confirmed: true, allocations: [{ party: 'artisan', recipientId: null, amount: '120.00' }],
    });
    await service.payCommission(contract.id, admin.id, { amount: '120.00', paymentReference: 'PAY-PAID' });

    await expect(service.invalidate(prospect.id, agreement.id, contract.id, admin.id, {
      confirmed: true, reason: 'Contrat erroné',
    })).rejects.toThrow('commission est déjà payée');
    expect((await db.getRepository(OpportunityContract).findOneByOrFail({ id: contract.id })).invalidatedAt).toBeNull();
    expect((await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: contract.id })).status).toBe('paid');
  });

  it('does not allow payment and invalidation to both succeed concurrently', async () => {
    const { admin, prospect, agreement, contract } = await createContract();
    await service.review(prospect.id, agreement.id, contract.id, admin.id, { decision: 'validate', confirmed: true });
    await service.validateCommission(contract.id, admin.id, {
      confirmed: true, allocations: [{ party: 'artisan', recipientId: null, amount: '120.00' }],
    });

    const outcomes = await Promise.allSettled([
      service.invalidate(prospect.id, agreement.id, contract.id, admin.id, { confirmed: true, reason: 'Contrat erroné' }),
      service.payCommission(contract.id, admin.id, { amount: '120.00', paymentReference: 'PAY-RACE' }),
    ]);

    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    const savedContract = await db.getRepository(OpportunityContract).findOneByOrFail({ id: contract.id });
    const commission = await db.getRepository(OpportunityCommission).findOneByOrFail({ contractId: contract.id });
    expect(commission.status).toBe(savedContract.invalidatedAt ? 'cancelled' : 'paid');
  });
});
