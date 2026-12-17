import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource, IsNull } from 'typeorm';
import { CompanyProspects1762700000000 } from '../../database/migrations/1762700000000-company-prospects.js';
import { CompanyAgreements1762800000000 } from '../../database/migrations/1762800000000-company-agreements.js';
import { OpportunityDisclosures1762900000000 } from '../../database/migrations/1762900000000-opportunity-disclosures.js';
import { CompanyAccounts1763000000000 } from '../../database/migrations/1763000000000-company-accounts.js';
import { DisclosureCompanyLink1763100000000 } from '../../database/migrations/1763100000000-disclosure-company-link.js';
import { CompanyOpportunityFollowUps1763200000000 } from '../../database/migrations/1763200000000-company-opportunity-follow-ups.js';
import { CompanyProspectRevisions1763300000000 } from '../../database/migrations/1763300000000-company-prospect-revisions.js';
import { CompanyProspectSourceDate1763400000000 } from '../../database/migrations/1763400000000-company-prospect-source-date.js';
import { CcimaCompanyImport1764500000000 } from '../../database/migrations/1764500000000-ccima-company-import.js';
import { CompanyFollowUpDeclarations1763500000000 } from '../../database/migrations/1763500000000-company-follow-up-declarations.js';
import { CompanyConnectionDeclarations1763600000000 } from '../../database/migrations/1763600000000-company-connection-declarations.js';
import { OpportunityContracts1763700000000 } from '../../database/migrations/1763700000000-opportunity-contracts.js';
import { OpportunityContractCorrections1763800000000 } from '../../database/migrations/1763800000000-opportunity-contract-corrections.js';
import { OpportunityCommissions1763900000000 } from '../../database/migrations/1763900000000-opportunity-commissions.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CompanyProspectRevision } from '../../entities/company-prospect-revision.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../../entities/company-opportunity-follow-up.entity.js';
import { OpportunityContract } from '../../entities/opportunity-contract.entity.js';
import { OpportunityCommission } from '../../entities/opportunity-commission.entity.js';
import { OPPORTUNITY_ENTITIES } from '../../entities/opportunity.entity.js';
import * as entities from '../../entities/index.js';
import { CompanyAgreementsService } from './company-agreements.service.js';
import { OpportunityDisclosuresService } from './opportunity-disclosures.service.js';
import { CompanyAccountsService } from './company-accounts.service.js';
import { CompanyOpportunityFollowUpsService } from './company-opportunity-follow-ups.service.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { ConfigService } from '@nestjs/config';
import { CompanyFollowedOpportunitiesService } from './company-followed-opportunities.service.js';
import { CompanyProspectsService } from './company-prospects.service.js';
import { CompanyProfileController } from './company-profile.controller.js';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OpportunityContractsService } from './opportunity-contracts.service.js';

const enabled = process.env.COMPANY_AGREEMENT_INTEGRATION === 'true';
const schema = `company_test_${randomUUID().replaceAll('-', '')}`;

describe.skipIf(!enabled)('company agreements on isolated local PostgreSQL schema', () => {
  let db: DataSource;
  let created = false;
  let service: CompanyAgreementsService;
  const adminId = randomUUID();
  const prospectId = randomUUID();
  const legacyProspectId = randomUUID();
  const opportunityId = randomUUID();
  const legacyEventId = randomUUID();

  beforeAll(async () => {
    const host = process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('Integration tests require a local database');
    db = new DataSource({
      type: 'postgres', host, port: Number(process.env.DB_PORT || 5432),
      username: process.env.DB_USERNAME || 'artisan', password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE || 'artisan_connect', schema,
      entities: [...Object.values(entities), ...OPPORTUNITY_ENTITIES, CompanyProspect, CompanyProspectRevision, CompanyAgreement, OpportunityDisclosure, CompanyAccountLink, CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent, OpportunityContract, OpportunityCommission], synchronize: false,
      extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await db.query(`CREATE TYPE "users_role_enum" AS ENUM ('artisan', 'client', 'institution', 'admin', 'editor', 'viewer')`);
    await db.query('CREATE TABLE "users" ("id" uuid PRIMARY KEY, "name" text, "email" text, "role" users_role_enum, "isActive" boolean, "verifiedEmail" boolean, "verifiedPhone" boolean)');
    await db.query('CREATE TABLE "opportunities" ("id" uuid PRIMARY KEY, "title" text, "status" text, "deadline" timestamptz)');
    await db.query('CREATE TABLE "opportunity_groups" ("id" uuid PRIMARY KEY, "opportunityId" uuid NOT NULL, "ownerId" uuid NOT NULL, "name" text NOT NULL)');
    await db.query(`INSERT INTO "users" ("id", "name", "email", "role", "isActive", "verifiedEmail", "verifiedPhone") VALUES ($1, 'Artisan Test', 'artisan@example.test', 'artisan', true, true, false)`, [adminId]);
    const runner = db.createQueryRunner();
    try {
      await new CompanyProspects1762700000000().up(runner);
      await runner.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "createdById")
        VALUES ($1, 'Fiche existante', 'https://legacy.example.test', 'Bois', $2)`, [legacyProspectId, adminId]);
      await new CompanyAgreements1762800000000().up(runner);
      await new OpportunityDisclosures1762900000000().up(runner);
      await runner.startTransaction();
      try {
        await new CompanyAccounts1763000000000().up(runner);
        await new DisclosureCompanyLink1763100000000().up(runner);
        await new CompanyOpportunityFollowUps1763200000000().up(runner);
        await new CompanyProspectRevisions1763300000000().up(runner);
        await new CompanyProspectSourceDate1763400000000().up(runner);
        await new CcimaCompanyImport1764500000000().up(runner);
        const legacyNoticeId = randomUUID(), legacyFollowUpId = randomUUID();
        await runner.query(`INSERT INTO "opportunities" ("id", "title", "status", "deadline") VALUES ($1, 'Ancien avis', 'published', now() + interval '1 day')`, [legacyNoticeId]);
        await runner.query(`INSERT INTO "company_opportunity_follow_ups" ("id", "prospectId", "opportunityId", "createdById") VALUES ($1, $2, $3, $4)`, [legacyFollowUpId, legacyProspectId, legacyNoticeId, adminId]);
        await runner.query(`INSERT INTO "company_opportunity_follow_up_events" ("id", "followUpId", "type", "details", "createdById") VALUES ($1, $2, 'application', 'Ancien événement interne', $3)`, [legacyEventId, legacyFollowUpId, adminId]);
        await new CompanyFollowUpDeclarations1763500000000().up(runner);
        const connectionMigration = new CompanyConnectionDeclarations1763600000000();
        await connectionMigration.up(runner);
        await new OpportunityContracts1763700000000().up(runner);
        const contractCorrections = new OpportunityContractCorrections1763800000000();
        await contractCorrections.up(runner);
        await contractCorrections.down(runner);
        await contractCorrections.up(runner);
        await new OpportunityCommissions1763900000000().up(runner);
        await connectionMigration.down(runner);
        await connectionMigration.up(runner);
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      }
    } finally { await runner.release(); }
    await db.query(`INSERT INTO "opportunities" ("id", "title", "status", "deadline") VALUES ($1, 'Avis de test', 'published', now() + interval '1 day')`, [opportunityId]);
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Test', 'https://example.test', 'Menuiserie', 'verified', $2)`, [prospectId, adminId]);
    service = new CompanyAgreementsService(db.getRepository(CompanyAgreement), db.getRepository(CompanyProspect));
  }, 30000);

  afterAll(async () => {
    if (db?.isInitialized) {
      try { if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`); }
      finally { await db.destroy(); }
    }
  });

  it('enforces one active agreement, preserves revoked history and allows a replacement', async () => {
    const input = {
      agreementReference: 'Accord-1', termsVersion: 'v1', signedOn: '2020-01-01',
      commissionBasisPoints: 1200, confirmed: true,
    };
    const agreement = await service.create(prospectId, adminId, input);
    await expect(service.create(prospectId, adminId, input)).rejects.toThrow('Un accord actif existe déjà');
    await service.revoke(prospectId, agreement.id, adminId, 'Accord remplacé');
    const replacement = await service.create(prospectId, adminId, { ...input, termsVersion: 'v2', commissionBasisPoints: 1000 });
    const history = await service.list(prospectId);
    expect(history).toHaveLength(2);
    expect(history.find((item) => item.id === agreement.id)).toMatchObject({ revocationReason: 'Accord remplacé', revokedById: adminId });
    expect(history.find((item) => item.id === replacement.id)).toMatchObject({ termsVersion: 'v2', commissionBasisPoints: 1000, revokedAt: null });
    const disclosures = new OpportunityDisclosuresService(db.getRepository(OpportunityDisclosure), db.getRepository(CompanyAgreement), db);
    await expect(disclosures.searchRecipients(replacement.id, 'artisan')).resolves.toMatchObject([{ id: adminId, role: 'artisan' }]);
    const disclosure = await disclosures.create(replacement.id, opportunityId, adminId, adminId);
    await expect(disclosures.list(replacement.id)).resolves.toMatchObject([{ recipient: { email: 'artisan@example.test' }, notice: { title: 'Avis de test' } }]);
    await expect(disclosures.create(replacement.id, opportunityId, adminId, adminId)).rejects.toThrow('Cette autorisation existe déjà');
    const disclosureId = disclosure.id;
    await expect(db.query('UPDATE "opportunity_disclosures" SET "revokedAt" = now() WHERE "id" = $1', [disclosureId])).rejects.toMatchObject({ code: '23514' });
    await disclosures.revoke(replacement.id, disclosureId, adminId, 'Erreur');
    await disclosures.create(replacement.id, opportunityId, adminId, adminId);
    await service.revoke(prospectId, replacement.id, adminId, 'Accord terminé');
    await expect(disclosures.create(replacement.id, opportunityId, adminId, adminId)).rejects.toThrow('accord est révoqué');
  });

  it('requires a verified company representative and revokes disclosures when the link is withdrawn', async () => {
    const companyId = randomUUID();
    const prospectId = randomUUID();
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Entreprise', 'https://company.example.test', 'Menuiserie', 'verified', $2)`, [prospectId, adminId]);
    await db.query(`INSERT INTO "users" ("id", "name", "email", "role", "isActive", "verifiedEmail", "verifiedPhone")
      VALUES ($1, 'Représentant', 'rep@example.test', 'company', true, false, false)`, [companyId]);
    const accounts = new CompanyAccountsService(db.getRepository(CompanyAccountLink), db.getRepository(CompanyProspect), db);
    const disclosures = new OpportunityDisclosuresService(db.getRepository(OpportunityDisclosure), db.getRepository(CompanyAgreement), db);
    await expect(accounts.myCompanies(companyId)).rejects.toThrow('contact vérifié');
    await expect(accounts.myCompanies(adminId)).rejects.toThrow('contact vérifié');
    await expect(accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Dossier' })).rejects.toThrow('contact vérifié');
    await db.query('UPDATE "users" SET "verifiedEmail" = true WHERE "id" = $1', [companyId]);
    await expect(accounts.myCompanies(companyId)).resolves.toEqual([]);
    await expect(accounts.search(prospectId, 'rep@')).resolves.toMatchObject([{ id: companyId }]);
    const agreement = await service.create(prospectId, adminId, {
      agreementReference: 'Accord-2', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true,
    });
    await expect(disclosures.searchRecipients(agreement.id, 'rep@')).resolves.toEqual([]);
    await expect(disclosures.create(agreement.id, opportunityId, companyId, adminId)).rejects.toThrow('rattaché à cet accord');
    const link = await accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Dossier' });
    expect(await accounts.myCompanies(companyId)).toEqual([{
      prospectId, companyName: 'Entreprise', linkedAt: expect.any(Date), hasActiveAgreement: true,
    }]);
    await expect(accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Dossier' })).rejects.toThrow('déjà rattaché');
    await expect(disclosures.searchRecipients(agreement.id, 'rep@')).resolves.toMatchObject([{ id: companyId }]);
    const otherProspectId = randomUUID();
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Autre', 'https://other.example.test', 'Menuiserie', 'verified', $2)`, [otherProspectId, adminId]);
    const otherAgreement = await service.create(otherProspectId, adminId, {
      agreementReference: 'Autre accord', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true,
    });
    const otherCompanyId = randomUUID();
    await db.query(`INSERT INTO "users" ("id", "name", "email", "role", "isActive", "verifiedEmail", "verifiedPhone")
      VALUES ($1, 'Autre représentant', 'other@example.test', 'company', true, true, false)`, [otherCompanyId]);
    await accounts.link(otherProspectId, otherCompanyId, adminId, { confirmed: true, evidenceReference: 'Autre dossier' });
    expect(await accounts.myCompanies(companyId)).toHaveLength(1);
    expect(await accounts.myCompanies(otherCompanyId)).toMatchObject([{ prospectId: otherProspectId, companyName: 'Autre' }]);
    const secondLink = await accounts.link(otherProspectId, companyId, adminId, { confirmed: true, evidenceReference: 'Autre mandat' });
    expect(await accounts.myCompanies(companyId)).toMatchObject([
      { prospectId: otherProspectId, companyName: 'Autre', hasActiveAgreement: true },
      { prospectId, companyName: 'Entreprise', hasActiveAgreement: true },
    ]);
    await accounts.revoke(otherProspectId, secondLink.id, adminId, 'Fin du second mandat');
    expect(await accounts.myCompanies(companyId)).toMatchObject([{ prospectId, companyName: 'Entreprise' }]);
    await expect(disclosures.create(otherAgreement.id, opportunityId, companyId, adminId)).rejects.toThrow('rattaché à cet accord');
    const disclosure = await disclosures.create(agreement.id, opportunityId, companyId, adminId);
    expect(disclosure.companyAccountLinkId).toBe(link.id);
    await accounts.revoke(prospectId, link.id, adminId, 'Fin du mandat');
    await expect(accounts.myCompanies(companyId)).resolves.toEqual([]);
    expect(await db.getRepository(OpportunityDisclosure).findOneByOrFail({ id: disclosure.id })).toMatchObject({
      revokedById: adminId, revocationReason: 'Rattachement retiré : Fin du mandat',
    });
    const newLink = await accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Nouveau mandat' });
    const newDisclosure = await disclosures.create(agreement.id, opportunityId, companyId, adminId);
    expect(newDisclosure.companyAccountLinkId).toBe(newLink.id);
    await service.revoke(prospectId, agreement.id, adminId, 'Fin de l’accord');
    await expect(accounts.myCompanies(companyId)).resolves.toMatchObject([{ prospectId, hasActiveAgreement: false }]);
    await db.query('UPDATE "users" SET "isActive" = false WHERE "id" = $1', [companyId]);
    await expect(accounts.myCompanies(companyId)).rejects.toThrow('contact vérifié');
  });

  it('keeps one follow-up per company and notice with an append-only reported history', async () => {
    const followUps = new CompanyOpportunityFollowUpsService(
      db.getRepository(CompanyOpportunityFollowUp), db.getRepository(CompanyOpportunityFollowUpEvent),
      db.getRepository(CompanyProspect), db.getRepository(Opportunity),
    );
    const pendingId = randomUUID();
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "createdById")
      VALUES ($1, 'À vérifier', 'https://pending.example.test', 'Menuiserie', $2)`, [pendingId, adminId]);
    await expect(followUps.create(pendingId, opportunityId, adminId)).rejects.toThrow('vérifié');
    const draftId = randomUUID();
    await db.query(`INSERT INTO "opportunities" ("id", "title", "status") VALUES ($1, 'Brouillon', 'draft')`, [draftId]);
    await expect(followUps.create(prospectId, draftId, adminId)).rejects.toThrow('publié ou archivé');
    const followUp = await followUps.create(prospectId, opportunityId, adminId);
    await expect(followUps.create(prospectId, opportunityId, adminId)).rejects.toThrow('déjà suivi');
    await expect(followUps.addEvent(pendingId, followUp.id, adminId, { type: 'note', details: 'Test' })).rejects.toThrow('introuvable');
    await expect(followUps.addEvent(prospectId, followUp.id, adminId, { type: 'signed', details: 'Test' })).rejects.toThrow('invalide');
    await expect(followUps.addEvent(prospectId, followUp.id, adminId, { type: 'application', details: '  ' })).rejects.toThrow();
    await followUps.addEvent(prospectId, followUp.id, adminId, { type: 'application', details: 'Dépôt annoncé par l’entreprise' });
    await db.query('UPDATE "opportunities" SET "status" = $1, "deadline" = now() - interval \'1 day\' WHERE "id" = $2', ['archived', opportunityId]);
    await followUps.addEvent(prospectId, followUp.id, adminId, { type: 'result', details: 'Résultat non confirmé' });
    const anotherProspectId = randomUUID();
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Autre suivi', 'https://followup.example.test', 'Menuiserie', 'verified', $2)`, [anotherProspectId, adminId]);
    const attempts = await Promise.allSettled([
      followUps.create(anotherProspectId, opportunityId, adminId),
      followUps.create(anotherProspectId, opportunityId, adminId),
    ]);
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 'rejected')).toHaveLength(1);
    const history = await followUps.list(prospectId);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ notice: { id: opportunityId, status: 'archived' }, events: [
      { type: 'result', details: 'Résultat non confirmé', createdById: adminId },
      { type: 'application', details: 'Dépôt annoncé par l’entreprise', createdById: adminId },
    ] });
  });

  it('lets representatives follow only notices disclosed for their own active company link', async () => {
    expect(await db.getRepository(CompanyOpportunityFollowUpEvent).findOneByOrFail({ id: legacyEventId })).toMatchObject({ origin: 'internal' });
    const companyId = randomUUID(), colleagueId = randomUUID(), prospectId = randomUUID(), otherProspectId = randomUUID(), noticeId = randomUUID();
    await db.query(`INSERT INTO "users" ("id", "name", "email", "role", "isActive", "verifiedEmail", "verifiedPhone")
      VALUES ($1, 'Représentant', 'follow@example.test', 'company', true, true, false), ($2, 'Collègue', 'colleague@example.test', 'company', true, true, false)`, [companyId, colleagueId]);
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Entreprise suivie', 'https://follow.example.test', 'Menuiserie', 'verified', $3), ($2, 'Autre entreprise', 'https://follow-other.example.test', 'Menuiserie', 'verified', $3)`, [prospectId, otherProspectId, adminId]);
    await db.query(`INSERT INTO "opportunities" ("id", "title", "status", "deadline") VALUES ($1, 'Avis suivi', 'published', now() + interval '1 day')`, [noticeId]);
    const accounts = new CompanyAccountsService(db.getRepository(CompanyAccountLink), db.getRepository(CompanyProspect), db);
    const disclosures = new OpportunityDisclosuresService(db.getRepository(OpportunityDisclosure), db.getRepository(CompanyAgreement), db);
    const agreement = await service.create(prospectId, adminId, {
      agreementReference: 'Suivi', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true,
    });
    const otherAgreement = await service.create(otherProspectId, adminId, {
      agreementReference: 'Autre', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true,
    });
    const link = await accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Mandat' });
    await accounts.link(prospectId, colleagueId, adminId, { confirmed: true, evidenceReference: 'Mandat collègue' });
    await accounts.link(otherProspectId, companyId, adminId, { confirmed: true, evidenceReference: 'Autre mandat' });
    const config = new ConfigService({ OPPORTUNITY_DISCLOSURE_ENFORCED: 'false' });
    const followed = new CompanyFollowedOpportunitiesService(db, config);
    await expect(followed.list(companyId)).rejects.toThrow('pas disponible');
    await expect(followed.follow(companyId, prospectId, noticeId)).rejects.toThrow('pas disponible');
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'connection', details: 'Rencontre' })).rejects.toThrow('pas disponible');
    config.set('OPPORTUNITY_DISCLOSURE_ENFORCED', 'true');
    await expect(followed.list(adminId)).rejects.toThrow('compte entreprise');
    await expect(followed.declare(adminId, prospectId, noticeId, { type: 'application', details: 'Dépôt' })).rejects.toThrow('compte entreprise');
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await expect(followed.follow(companyId, prospectId, noticeId)).rejects.toThrow('autorisation administrative');
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'result', details: 'Test' })).rejects.toThrow('autorisation administrative');
    const grant = await disclosures.create(agreement.id, noticeId, companyId, adminId);
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'application', details: 'Test' })).rejects.toThrow('suivi autorisé');
    await expect(followed.follow(companyId, otherProspectId, noticeId)).rejects.toThrow('autorisation administrative');
    const attempts = await Promise.allSettled([
      followed.follow(companyId, prospectId, noticeId),
      followed.follow(companyId, prospectId, noticeId),
    ]);
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 'rejected')).toHaveLength(1);
    const followUp = await db.getRepository(CompanyOpportunityFollowUp).findOneByOrFail({ prospectId, opportunityId: noticeId });
    const internal = await db.getRepository(CompanyOpportunityFollowUpEvent).save({ followUpId: followUp.id, type: 'note', details: 'Note interne confidentielle', createdById: adminId });
    expect(internal.origin).toBe('internal');
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'note', details: 'Test' })).rejects.toThrow('invalide');
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'application', details: '  ' })).rejects.toThrow();
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'result', details: 'x'.repeat(2001) })).rejects.toThrow();
    await expect(followed.declare(companyId, otherProspectId, noticeId, { type: 'connection', details: 'Test' })).rejects.toThrow('autorisation administrative');
    await followed.declare(companyId, prospectId, noticeId, { type: 'application', details: '  Dépôt annoncé  ' });
    const adminHistory = await new CompanyOpportunityFollowUpsService(
      db.getRepository(CompanyOpportunityFollowUp), db.getRepository(CompanyOpportunityFollowUpEvent),
      db.getRepository(CompanyProspect), db.getRepository(Opportunity),
    ).list(prospectId);
    expect(adminHistory[0].events).toEqual(expect.arrayContaining([
      expect.objectContaining({ origin: 'internal', details: 'Note interne confidentielle' }),
      expect.objectContaining({ origin: 'company', details: 'Dépôt annoncé' }),
    ]));
    expect(await followed.list(companyId)).toEqual([{ prospectId, companyName: 'Entreprise suivie', opportunityId: noticeId, title: 'Avis suivi', expired: false, declarations: [
      { id: expect.any(String), type: 'application', details: 'Dépôt annoncé', createdById: companyId, createdAt: expect.any(Date) },
    ] }]);
    await expect(followed.list(colleagueId)).resolves.toEqual([]);
    await expect(followed.declare(colleagueId, prospectId, noticeId, { type: 'connection', details: 'Test' })).rejects.toThrow('autorisation administrative');
    await disclosures.create(agreement.id, noticeId, colleagueId, adminId);
    expect((await followed.list(colleagueId))[0].declarations).toHaveLength(1);
    const module = await Test.createTestingModule({
      controllers: [CompanyProfileController],
      providers: [{ provide: CompanyAccountsService, useValue: accounts }, { provide: CompanyFollowedOpportunitiesService, useValue: followed }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { id: string }; headers: { 'x-test-user'?: string } }, _res: unknown, next: () => void) => {
      req.user = { id: req.headers['x-test-user'] ?? companyId };
      next();
    });
    await app.init();
    const declarationUrl = `/opportunities/company/companies/${prospectId}/follow-ups/${noticeId}/declarations`;
    try {
      await request(app.getHttpServer()).post(declarationUrl).set('x-test-user', adminId).send({ type: 'connection', details: 'Test' }).expect(403);
      await request(app.getHttpServer()).post(declarationUrl).send({ type: 'note', details: 'Test' }).expect(400);
      await request(app.getHttpServer()).post(`/opportunities/company/companies/invalide/follow-ups/${noticeId}/declarations`).send({ type: 'result', details: 'Test' }).expect(400);
      await request(app.getHttpServer()).post(declarationUrl).send({ type: 'connection', details: 'Rencontre annoncée' }).expect(201);
      const response = await request(app.getHttpServer()).get('/opportunities/company/follow-ups').expect(200);
      expect(response.body[0].declarations).toHaveLength(2);
      expect(response.body[0].declarations).toEqual(expect.arrayContaining([
        expect.objectContaining({ type: 'connection', details: 'Rencontre annoncée', createdById: companyId }),
      ]));
      expect(JSON.stringify(response.body)).not.toContain('Note interne confidentielle');
    } finally { await app.close(); }
    expect((await followed.list(colleagueId))[0].declarations).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'connection', details: 'Rencontre annoncée' }),
    ]));
    const updatedAdminHistory = await new CompanyOpportunityFollowUpsService(
      db.getRepository(CompanyOpportunityFollowUp), db.getRepository(CompanyOpportunityFollowUpEvent),
      db.getRepository(CompanyProspect), db.getRepository(Opportunity),
    ).list(prospectId);
    expect(updatedAdminHistory[0].events).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'connection', origin: 'company', details: 'Rencontre annoncée' }),
    ]));
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(`UPDATE "opportunity_disclosures" SET "revokedAt" = now(), "revokedById" = $1, "revocationReason" = 'Test' WHERE "id" = $2`, [adminId, grant.id]);
      let completed = false;
      const concurrent = followed.declare(companyId, prospectId, noticeId, { type: 'result', details: 'Concurrent' })
        .then(() => { completed = true; return 'saved'; }, () => { completed = true; return 'rejected'; });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(completed).toBe(false);
      await runner.commitTransaction();
      expect(await concurrent).toBe('rejected');
      expect(await db.getRepository(CompanyOpportunityFollowUpEvent).countBy({ followUpId: followUp.id, details: 'Concurrent' })).toBe(0);
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'connection', details: 'Test' })).rejects.toThrow('autorisation administrative');
    await expect(followed.follow(companyId, prospectId, noticeId)).rejects.toThrow('autorisation administrative');
    await disclosures.create(agreement.id, noticeId, companyId, adminId);
    await accounts.revoke(prospectId, link.id, adminId, 'Fin du mandat');
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await accounts.link(prospectId, companyId, adminId, { confirmed: true, evidenceReference: 'Nouveau mandat' });
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await disclosures.create(agreement.id, noticeId, companyId, adminId);
    expect(await followed.list(companyId)).toHaveLength(1);
    await db.query('UPDATE "opportunities" SET "deadline" = now() - interval \'1 day\' WHERE "id" = $1', [noticeId]);
    expect((await followed.list(companyId))[0]).toMatchObject({ expired: true });
    await followed.declare(companyId, prospectId, noticeId, { type: 'result', details: 'Résultat annoncé' });
    await followed.declare(companyId, prospectId, noticeId, { type: 'connection', details: 'Rencontre après échéance' });
    expect((await followed.list(colleagueId))[0].declarations).toHaveLength(4);
    const migrationRunner = db.createQueryRunner();
    try {
      await expect(new CompanyFollowUpDeclarations1763500000000().down(migrationRunner)).rejects.toThrow('déclarations entreprise');
      await expect(new CompanyConnectionDeclarations1763600000000().down(migrationRunner)).rejects.toThrow('mise en relation');
      await expect(db.query(`INSERT INTO "company_opportunity_follow_up_events" ("followUpId", "type", "details", "createdById", "origin") VALUES ($1, 'note', 'Test', $2, 'company')`, [followUp.id, companyId])).rejects.toMatchObject({ code: '23514' });
    } finally { await migrationRunner.release(); }
    await expect(followed.follow(companyId, prospectId, noticeId)).rejects.toThrow('autorisation administrative');
    await db.query('UPDATE "opportunities" SET "status" = $1 WHERE "id" = $2', ['archived', noticeId]);
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'connection', details: 'Test' })).rejects.toThrow('autorisation administrative');
    await db.query('UPDATE "opportunities" SET "status" = $1 WHERE "id" = $2', ['published', noticeId]);
    await db.query('UPDATE "opportunities" SET "deadline" = now() + interval \'1 day\' WHERE "id" = $1', [noticeId]);
    await service.revoke(prospectId, agreement.id, adminId, 'Fin de l’accord');
    await expect(followed.list(companyId)).resolves.toEqual([]);
    await expect(followed.declare(companyId, prospectId, noticeId, { type: 'result', details: 'Test' })).rejects.toThrow('autorisation administrative');
    await service.revoke(otherProspectId, otherAgreement.id, adminId, 'Fin de l’accord');
    await db.query('UPDATE "users" SET "isActive" = false WHERE "id" = $1', [companyId]);
    await expect(followed.list(companyId)).rejects.toThrow('compte entreprise');
  });

  it('protects contract confirmations, preserves decisions and supports expired published notices', async () => {
    const companyId = randomUUID(), colleagueId = randomUUID(), artisanId = randomUUID(), strangerId = randomUUID();
    const companyProspectId = randomUUID(), noticeId = randomUUID(), groupId = randomUUID();
    await db.query(`INSERT INTO "users" ("id", "name", "email", "role", "isActive", "verifiedEmail", "verifiedPhone")
      VALUES ($1, 'Entreprise', 'contract-company@example.test', 'company', true, true, false),
             ($2, 'Collègue', 'contract-colleague@example.test', 'company', true, true, false),
             ($3, 'Artisan', 'contract-artisan@example.test', 'artisan', true, true, false),
             ($4, 'Autre artisan', 'contract-other@example.test', 'artisan', true, true, false)`, [companyId, colleagueId, artisanId, strangerId]);
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Entreprise contrat', 'https://contract.example.test', 'Bois', 'verified', $2)`, [companyProspectId, adminId]);
    await db.query(`INSERT INTO "opportunities" ("id", "title", "status", "deadline") VALUES ($1, 'Avis contrat', 'published', now() + interval '1 day')`, [noticeId]);
    await db.query('INSERT INTO "opportunity_groups" ("id", "opportunityId", "ownerId", "name") VALUES ($1, $2, $3, $4)', [groupId, noticeId, artisanId, 'Groupement']);
    const accounts = new CompanyAccountsService(db.getRepository(CompanyAccountLink), db.getRepository(CompanyProspect), db);
    const disclosures = new OpportunityDisclosuresService(db.getRepository(OpportunityDisclosure), db.getRepository(CompanyAgreement), db);
    const agreement = await service.create(companyProspectId, adminId, {
      agreementReference: 'Contrat préalable', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true,
    });
    const link = await accounts.link(companyProspectId, companyId, adminId, { confirmed: true, evidenceReference: 'Mandat' });
    await accounts.link(companyProspectId, colleagueId, adminId, { confirmed: true, evidenceReference: 'Mandat' });
    const artisanGrant = await disclosures.create(agreement.id, noticeId, artisanId, adminId);
    await disclosures.create(agreement.id, noticeId, companyId, adminId);
    const config = new ConfigService({ OPPORTUNITY_DISCLOSURE_ENFORCED: 'true' });
    const followed = new CompanyFollowedOpportunitiesService(db, config);
    const followUp = await followed.follow(companyId, companyProspectId, noticeId);
    const contracts = new OpportunityContractsService(db, config);
    const input = { followUpId: followUp.id, artisanId, groupId, reference: ' Marché-1 ', amountExcludingTax: '123456.78', currency: 'XAF' };
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, artisanId: strangerId })).rejects.toThrow('artisan individuellement autorisé');
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, amountExcludingTax: '1.001' })).rejects.toThrow('Montant');
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, currency: 'ZZZ' })).rejects.toThrow('Devise');
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, groupId: randomUUID() })).rejects.toThrow('groupement');
    const contract = await contracts.create(companyProspectId, agreement.id, adminId, input);
    await expect(contracts.invalidate(companyProspectId, agreement.id, contract.id, adminId, { reason: 'Erreur', confirmed: true })).rejects.toThrow('validation active');
    await expect(db.query('UPDATE "opportunity_contracts" SET "invalidatedAt" = now(), "invalidatedById" = $1, "invalidationReason" = $2 WHERE "id" = $3', [adminId, 'Erreur', contract.id])).rejects.toThrow();
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, reference: 'marché-1' })).rejects.toThrow('référence');
    const duplicates = await Promise.allSettled([
      contracts.create(companyProspectId, agreement.id, adminId, { ...input, reference: 'Concurrent' }),
      contracts.create(companyProspectId, agreement.id, adminId, { ...input, reference: ' concurrent ' }),
    ]);
    expect(duplicates.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(duplicates.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const rejected = await contracts.create(companyProspectId, agreement.id, adminId, { ...input, reference: 'Correction' });
    await expect(contracts.review(companyProspectId, agreement.id, rejected.id, adminId, { decision: 'reject', reason: ' ' })).rejects.toThrow('Motif');
    await contracts.review(companyProspectId, agreement.id, rejected.id, adminId, { decision: 'reject', reason: 'Référence incorrecte' });
    const replacement = await contracts.create(companyProspectId, agreement.id, adminId, { ...input, reference: 'Correction' });
    expect(replacement.id).not.toBe(rejected.id);
    expect(await contracts.listMine(companyId)).toEqual(expect.arrayContaining([expect.objectContaining({ id: contract.id, amountExcludingTax: '123456.78', groupName: 'Groupement' })]));
    expect(await contracts.listMine(artisanId)).toEqual(expect.arrayContaining([expect.objectContaining({ id: contract.id, noticeTitle: 'Avis contrat' })]));
    expect(JSON.stringify(await contracts.listMine(artisanId))).not.toContain('Référence incorrecte');
    await expect(contracts.listMine(colleagueId)).resolves.toEqual([]);
    await expect(contracts.listMine(strangerId)).resolves.toEqual([]);
    await expect(contracts.confirm(contract.id, colleagueId, { confirmed: true })).rejects.toThrow('non autorisé');
    await expect(contracts.confirm(contract.id, companyId, { confirmed: false })).rejects.toThrow('Confirmez');
    await expect(contracts.review(companyProspectId, agreement.id, contract.id, adminId, { decision: 'validate', confirmed: true })).rejects.toThrow('deux confirmations');
    config.set('OPPORTUNITY_DISCLOSURE_ENFORCED', 'false');
    await expect(contracts.listMine(companyId)).rejects.toThrow('pas disponible');
    await expect(contracts.confirm(contract.id, companyId, { confirmed: true })).rejects.toThrow('pas disponible');
    config.set('OPPORTUNITY_DISCLOSURE_ENFORCED', 'true');
    await db.query(`UPDATE "opportunities" SET "deadline" = now() - interval '1 day' WHERE "id" = $1`, [noticeId]);
    await contracts.confirm(contract.id, companyId, { confirmed: true });
    await expect(contracts.confirm(contract.id, companyId, { confirmed: true })).rejects.toThrow('déjà confirmée');
    await disclosures.revoke(agreement.id, artisanGrant.id, adminId, 'Test');
    await expect(contracts.listMine(artisanId)).resolves.toEqual([]);
    await expect(contracts.confirm(contract.id, artisanId, { confirmed: true })).rejects.toThrow('non autorisé');
    await db.query(`UPDATE "opportunities" SET "deadline" = now() + interval '1 day' WHERE "id" = $1`, [noticeId]);
    await disclosures.create(agreement.id, noticeId, artisanId, adminId);
    await db.query(`UPDATE "opportunities" SET "deadline" = now() - interval '1 day' WHERE "id" = $1`, [noticeId]);
    const concurrent = await Promise.allSettled([
      contracts.confirm(contract.id, artisanId, { confirmed: true }),
      contracts.confirm(contract.id, artisanId, { confirmed: true }),
    ]);
    expect(concurrent.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    await expect(contracts.review(companyProspectId, agreement.id, contract.id, artisanId, { decision: 'validate', confirmed: true })).rejects.toThrow('indépendante');
    await contracts.review(companyProspectId, agreement.id, contract.id, adminId, { decision: 'validate', confirmed: true });
    expect((await contracts.listAdmin(companyProspectId, agreement.id)).find((item) => item.id === contract.id)).toMatchObject({ status: 'validated', reviewedById: adminId, companyConfirmedById: companyId });
    await expect(contracts.review(companyProspectId, agreement.id, contract.id, adminId, { decision: 'reject', reason: 'Test' })).rejects.toThrow('déjà été examiné');
    const original = await db.getRepository(OpportunityContract).findOneByOrFail({ id: contract.id });
    await expect(contracts.invalidate(companyProspectId, agreement.id, contract.id, adminId, { reason: ' ', confirmed: true })).rejects.toThrow('Motif');
    await expect(contracts.invalidate(companyProspectId, agreement.id, contract.id, adminId, { reason: 'Correction' })).rejects.toThrow('Confirmez');
    await expect(contracts.invalidate(randomUUID(), agreement.id, contract.id, adminId, { reason: 'Correction', confirmed: true })).rejects.toThrow('introuvable');
    const cancellations = await Promise.allSettled([
      contracts.invalidate(companyProspectId, agreement.id, contract.id, adminId, { reason: 'Erreur interne confidentielle', confirmed: true }),
      contracts.invalidate(companyProspectId, agreement.id, contract.id, adminId, { reason: 'Erreur interne confidentielle', confirmed: true }),
    ]);
    expect(cancellations.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(cancellations.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const cancelled = await db.getRepository(OpportunityContract).findOneByOrFail({ id: contract.id });
    expect(cancelled).toMatchObject({ status: 'validated', invalidatedById: adminId, invalidationReason: 'Erreur interne confidentielle',
      companyConfirmedAt: original.companyConfirmedAt, companyConfirmedById: original.companyConfirmedById,
      artisanConfirmedAt: original.artisanConfirmedAt, reviewedAt: original.reviewedAt, reviewedById: original.reviewedById });
    expect(cancelled.invalidatedAt).toBeInstanceOf(Date);
    expect(await contracts.listMine(artisanId)).toEqual(expect.arrayContaining([expect.objectContaining({ id: contract.id, invalidatedAt: expect.any(Date) })]));
    expect(JSON.stringify(await contracts.listMine(artisanId))).not.toContain('Erreur interne confidentielle');
    await expect(contracts.confirm(contract.id, artisanId, { confirmed: true })).rejects.toThrow('n’attend plus');
    await expect(contracts.create(companyProspectId, agreement.id, adminId, input)).rejects.toThrow('dossier annulé');
    await expect(contracts.create(companyProspectId, agreement.id, adminId, { ...input, replacesContractId: replacement.id })).rejects.toThrow('refusé ou');
    const corrections = await Promise.allSettled([
      contracts.create(companyProspectId, agreement.id, adminId, { ...input, replacesContractId: contract.id }),
      contracts.create(companyProspectId, agreement.id, adminId, { ...input, replacesContractId: contract.id }),
    ]);
    const createdCorrections = corrections.filter((result) => result.status === 'fulfilled');
    expect(createdCorrections).toHaveLength(1);
    expect(corrections.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const corrected = createdCorrections[0].value;
    expect(corrected).toMatchObject({ replacesContractId: contract.id, status: 'pending', companyConfirmedAt: null, artisanConfirmedAt: null, reviewedAt: null });
    expect(await contracts.listAdmin(companyProspectId, agreement.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: contract.id, replacedById: corrected.id }),
    ]));
    await expect(db.query(`INSERT INTO "opportunity_contracts" ("followUpId", "agreementId", "artisanId", "reference", "amountExcludingTax", "currency", "createdById", "replacesContractId")
      VALUES ($1, $2, $3, 'Autre référence', 1, 'XAF', $4, $5)`, [followUp.id, agreement.id, artisanId, adminId, contract.id])).rejects.toThrow();
    expect((await contracts.findDuplicates(companyProspectId, { reference: input.reference })).items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: contract.id, replacedById: corrected.id, invalidatedAt: expect.any(Date) }),
    ]));
    await expect(contracts.review(companyProspectId, agreement.id, corrected.id, adminId, { decision: 'validate', confirmed: true })).rejects.toThrow('deux confirmations');
    await contracts.review(companyProspectId, agreement.id, corrected.id, adminId, { decision: 'reject', reason: 'Nouvelle erreur' });
    const correctedAgain = await contracts.create(companyProspectId, agreement.id, adminId, { ...input, replacesContractId: corrected.id });
    await contracts.confirm(correctedAgain.id, companyId, { confirmed: true });
    await contracts.confirm(correctedAgain.id, artisanId, { confirmed: true });
    await contracts.review(companyProspectId, agreement.id, correctedAgain.id, adminId, { decision: 'validate', confirmed: true });
    expect((await db.getRepository(OpportunityContract).findOneByOrFail({ id: correctedAgain.id })).status).toBe('validated');
    const correctionRunner = db.createQueryRunner();
    await correctionRunner.startTransaction();
    try { await expect(new OpportunityContractCorrections1763800000000().down(correctionRunner)).rejects.toThrow('corrections de contrat'); }
    finally { await correctionRunner.rollbackTransaction(); await correctionRunner.release(); }
    const companyGrant = await db.getRepository(OpportunityDisclosure).findOneByOrFail({ agreementId: agreement.id, opportunityId: noticeId, recipientId: companyId, revokedAt: IsNull() });
    const revokeRunner = db.createQueryRunner();
    await revokeRunner.connect();
    await revokeRunner.startTransaction();
    try {
      await revokeRunner.query(`UPDATE "opportunity_disclosures" SET "revokedAt" = now(), "revokedById" = $1, "revocationReason" = 'Test' WHERE "id" = $2`, [adminId, companyGrant.id]);
      let completed = false;
      const confirming = contracts.confirm(replacement.id, companyId, { confirmed: true })
        .then(() => { completed = true; return 'saved'; }, () => { completed = true; return 'rejected'; });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(completed).toBe(false);
      await revokeRunner.commitTransaction();
      expect(await confirming).toBe('rejected');
      expect((await db.getRepository(OpportunityContract).findOneByOrFail({ id: replacement.id })).companyConfirmedAt).toBeNull();
    } finally {
      if (revokeRunner.isTransactionActive) await revokeRunner.rollbackTransaction();
      await revokeRunner.release();
    }
    await accounts.revoke(companyProspectId, link.id, adminId, 'Mandat terminé');
    await expect(contracts.listMine(companyId)).resolves.toEqual([]);
    await db.query('UPDATE "opportunities" SET "status" = $1 WHERE "id" = $2', ['archived', noticeId]);
    await expect(contracts.listMine(artisanId)).resolves.toEqual([]);
    await expect(contracts.confirm(replacement.id, artisanId, { confirmed: true })).rejects.toThrow('non autorisé');
    await db.query('UPDATE "opportunities" SET "status" = $1 WHERE "id" = $2', ['published', noticeId]);
    await service.revoke(companyProspectId, agreement.id, adminId, 'Fin de l’accord');
    await expect(contracts.listMine(artisanId)).resolves.toEqual([]);
    await expect(contracts.confirm(replacement.id, artisanId, { confirmed: true })).rejects.toThrow('non autorisé');
    const runner = db.createQueryRunner();
    try { await expect(new OpportunityContracts1763700000000().down(runner)).rejects.toThrow('dossiers de contrat'); }
    finally { await runner.release(); }
  });

  it('finds possible contract duplicates across notices and agreements only within the selected company', async () => {
    const firstProspect = randomUUID(), otherProspect = randomUUID();
    const firstNotice = randomUUID(), secondNotice = randomUUID();
    const oldFollowUp = randomUUID(), newFollowUp = randomUUID(), otherFollowUp = randomUUID();
    await db.query(`INSERT INTO "company_prospects" ("id", "name", "sourceUrl", "activity", "status", "createdById")
      VALUES ($1, 'Entreprise doublons', 'https://duplicate-contract.example.test', 'Bois', 'verified', $3),
             ($2, 'Autre entreprise', 'https://other-contract.example.test', 'Bois', 'verified', $3)`, [firstProspect, otherProspect, adminId]);
    await db.query(`INSERT INTO "opportunities" ("id", "title", "status", "deadline") VALUES
      ($1, 'Ancien avis', 'archived', now() - interval '1 day'), ($2, 'Nouvel avis', 'published', now() + interval '1 day')`, [firstNotice, secondNotice]);
    await db.query(`INSERT INTO "company_opportunity_follow_ups" ("id", "prospectId", "opportunityId", "createdById") VALUES
      ($1, $4, $6, $7), ($2, $4, $8, $7), ($3, $5, $6, $7)`, [oldFollowUp, newFollowUp, otherFollowUp, firstProspect, otherProspect, firstNotice, adminId, secondNotice]);
    const agreementInput = { agreementReference: 'Ancien accord', termsVersion: 'v1', signedOn: '2020-01-01', commissionBasisPoints: 1200, confirmed: true };
    const oldAgreement = await service.create(firstProspect, adminId, agreementInput);
    await service.revoke(firstProspect, oldAgreement.id, adminId, 'Remplacé');
    const newAgreement = await service.create(firstProspect, adminId, { ...agreementInput, agreementReference: 'Nouvel accord' });
    const otherAgreement = await service.create(otherProspect, adminId, agreementInput);
    const oldId = randomUUID(), newId = randomUUID(), otherId = randomUUID();
    await db.query(`INSERT INTO "opportunity_contracts"
      ("id", "followUpId", "agreementId", "artisanId", "reference", "amountExcludingTax", "currency", "status", "createdById", "reviewedById", "reviewedAt", "reviewReason")
      VALUES ($1, $4, $7, $10, 'REF-2026', 100, 'XAF', 'rejected', $10, $10, now(), 'Corrigé'),
             ($2, $5, $8, $10, 'ref-2026', 100, 'XAF', 'pending', $10, NULL, NULL, NULL),
             ($3, $6, $9, $10, 'REF-2026', 100, 'XAF', 'pending', $10, NULL, NULL, NULL)`,
    [oldId, newId, otherId, oldFollowUp, newFollowUp, otherFollowUp, oldAgreement.id, newAgreement.id, otherAgreement.id, adminId]);
    const contracts = new OpportunityContractsService(db, new ConfigService());
    await expect(contracts.create(firstProspect, newAgreement.id, adminId, { followUpId: newFollowUp, artisanId: adminId, reference: 'Autre', amountExcludingTax: '1', currency: 'XAF', replacesContractId: otherId })).rejects.toThrow('cette entreprise');
    await expect(contracts.findDuplicates(firstProspect, { reference: '  ReF-2026  ' })).resolves.toEqual({
      items: expect.arrayContaining([
        expect.objectContaining({ id: oldId, status: 'rejected', noticeTitle: 'Ancien avis', agreementReference: 'Ancien accord' }),
        expect.objectContaining({ id: newId, status: 'pending', noticeTitle: 'Nouvel avis', agreementReference: 'Nouvel accord' }),
      ]),
      truncated: false,
    });
    expect((await contracts.findDuplicates(firstProspect, { reference: 'ref-2026' })).items).toHaveLength(2);
    expect((await contracts.findDuplicates(otherProspect, { reference: 'ref-2026' })).items.map((item) => item.id)).toEqual([otherId]);
    await expect(contracts.findDuplicates(firstProspect, { reference: 'ref-2026-autre' })).resolves.toEqual({ items: [], truncated: false });
    await expect(contracts.findDuplicates(firstProspect, { reference: '  ' })).rejects.toThrow('Référence');
    await expect(contracts.findDuplicates(firstProspect, { reference: 42 })).rejects.toThrow('Référence');
    await expect(contracts.findDuplicates(firstProspect, { reference: 'x'.repeat(201) })).rejects.toThrow('Référence');
    await expect(contracts.findDuplicates(randomUUID(), { reference: 'REF-2026' })).rejects.toThrow('introuvable');
    const disclosures = new OpportunityDisclosuresService(db.getRepository(OpportunityDisclosure), db.getRepository(CompanyAgreement), db);
    await expect(contracts.create(firstProspect, newAgreement.id, adminId, {
      followUpId: newFollowUp, artisanId: adminId, reference: 'Référence corrigée', amountExcludingTax: '1', currency: 'XAF', replacesContractId: oldId,
    })).rejects.toThrow('artisan individuellement autorisé');
    await disclosures.create(newAgreement.id, secondNotice, adminId, adminId);
    const crossAgreement = await contracts.create(firstProspect, newAgreement.id, adminId, {
      followUpId: newFollowUp, artisanId: adminId, reference: 'Référence corrigée', amountExcludingTax: '1', currency: 'XAF', replacesContractId: oldId,
    });
    expect(crossAgreement.replacesContractId).toBe(oldId);
    expect((await contracts.findDuplicates(firstProspect, { reference: 'REF-2026' })).items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: oldId, replacedById: crossAgreement.id }),
    ]));
    await db.query(`INSERT INTO "opportunity_contracts"
      ("followUpId", "agreementId", "artisanId", "reference", "amountExcludingTax", "currency", "status", "createdById", "reviewedById", "reviewedAt", "reviewReason")
      SELECT $1, $2, $3, 'ref-2026', 100, 'XAF', 'rejected', $3, $3, now(), 'Historique' FROM generate_series(1, 18)`,
    [oldFollowUp, oldAgreement.id, adminId]);
    const exactlyTwenty = await contracts.findDuplicates(firstProspect, { reference: 'REF-2026' });
    expect(exactlyTwenty.items).toHaveLength(20);
    expect(exactlyTwenty.truncated).toBe(false);
    await db.query(`INSERT INTO "opportunity_contracts"
      ("followUpId", "agreementId", "artisanId", "reference", "amountExcludingTax", "currency", "status", "createdById", "reviewedById", "reviewedAt", "reviewReason")
      VALUES ($1, $2, $3, 'ref-2026', 100, 'XAF', 'rejected', $3, $3, now(), 'Historique')`,
    [oldFollowUp, oldAgreement.id, adminId]);
    const limited = await contracts.findDuplicates(firstProspect, { reference: 'REF-2026' });
    expect(limited.items).toHaveLength(20);
    expect(limited.truncated).toBe(true);
    expect(limited.items.every((item) => item.id !== otherId)).toBe(true);
  });

  it('audits corrections, rejects stale reviews and serializes concurrent edits', async () => {
    const prospects = new CompanyProspectsService(db.getRepository(CompanyProspect), db.getRepository(Opportunity), db);
    expect(await db.getRepository(CompanyProspect).findOneByOrFail({ id: legacyProspectId })).toMatchObject({ name: 'Fiche existante', revision: 0, sourceObservedOn: null });
    const item = await prospects.create(adminId, {
      name: 'Fiche initiale', sourceUrl: 'https://initial.example.test', activity: 'Bois', location: 'Yaoundé', trades: ['menuiserie'],
    });
    await prospects.create(adminId, {
      name: 'Autre fiche', sourceUrl: 'https://duplicate.example.test', activity: 'Bois', trades: ['menuiserie'],
    });
    const input = {
      name: 'Fiche corrigée', sourceUrl: 'https://corrected.example.test', activity: 'Menuiserie',
      location: 'Douala', trades: ['menuiserie'], revision: 0,
    };
    await expect(prospects.update(item.id, adminId, { ...input, sourceUrl: 'http://invalid.example.test' })).rejects.toThrow('HTTPS');
    await expect(prospects.update(item.id, adminId, { ...input, trades: [] })).rejects.toThrow('métier');
    const competing = await Promise.allSettled([
      prospects.update(item.id, adminId, input),
      prospects.update(item.id, adminId, { ...input, name: 'Autre correction' }),
    ]);
    expect(competing.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(competing.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const current = await db.getRepository(CompanyProspect).findOneByOrFail({ id: item.id });
    expect(current.revision).toBe(1);
    const history = await prospects.revisions(item.id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      prospectId: item.id, revision: 1, createdById: adminId,
      previousValues: { name: 'Fiche initiale', sourceUrl: 'https://initial.example.test/' },
      updatedValues: { name: current.name, sourceUrl: 'https://corrected.example.test/' },
    });
    await expect(prospects.review(item.id, adminId, 'verified', 0)).rejects.toThrow('modifiée');
    await expect(prospects.update(item.id, adminId, { ...input, revision: 0 })).rejects.toThrow('modifiée');
    await expect(prospects.update(item.id, adminId, { ...input, revision: 1, sourceUrl: 'https://duplicate.example.test' })).rejects.toThrow('source est déjà enregistrée');
    expect((await db.getRepository(CompanyProspect).findOneByOrFail({ id: item.id })).revision).toBe(1);
    expect(await prospects.revisions(item.id)).toHaveLength(1);
    await expect(prospects.update(item.id, adminId, {
      name: current.name, sourceUrl: current.sourceUrl, activity: current.activity,
      location: current.location, trades: current.trades, revision: 1,
    })).rejects.toThrow('Aucune modification');
    await prospects.update(item.id, adminId, { ...input, name: current.name, location: 'Bafoussam', revision: 1 });
    expect(await prospects.revisions(item.id)).toMatchObject([
      { revision: 2, previousValues: { location: 'Douala' }, updatedValues: { location: 'Bafoussam' } },
      { revision: 1, previousValues: { sourceUrl: 'https://initial.example.test/' } },
    ]);
    await expect(prospects.review(item.id, adminId, 'verified', 1)).rejects.toThrow('modifiée');
    await prospects.review(item.id, adminId, 'verified', 2);
    await expect(prospects.update(item.id, adminId, { ...input, revision: 2 })).rejects.toThrow('en attente');
    expect(await prospects.revisions(item.id)).toHaveLength(2);
  });

  it('does not validate a stale revision when an edit races with review', async () => {
    const prospects = new CompanyProspectsService(db.getRepository(CompanyProspect), db.getRepository(Opportunity), db);
    const details = { name: 'Avant', sourceUrl: 'https://race.example.test', activity: 'Bois', location: '', trades: ['menuiserie'] };
    const item = await prospects.create(adminId, details);
    const results = await Promise.allSettled([
      prospects.update(item.id, adminId, { ...details, name: 'Après', revision: 0 }),
      prospects.review(item.id, adminId, 'verified', 0),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const current = await db.getRepository(CompanyProspect).findOneByOrFail({ id: item.id });
    expect(current.status === 'verified' ? current.revision === 0 && current.name === 'Avant' : current.revision === 1 && current.name === 'Après').toBe(true);
  });

  it('flags exact normalized names and current or historical sources without changing prospects', async () => {
    const prospects = new CompanyProspectsService(db.getRepository(CompanyProspect), db.getRepository(Opportunity), db);
    const first = await prospects.create(adminId, {
      name: 'Société Ébène', sourceUrl: 'https://old-source.example.test/path', activity: 'Bois', location: 'Douala', trades: ['menuiserie'],
    });
    const second = await prospects.create(adminId, {
      name: 'societe   ebene', sourceUrl: 'https://current-source.example.test', activity: 'Bois', location: 'Yaoundé', trades: ['menuiserie'],
    });
    await prospects.update(first.id, adminId, {
      name: 'Société Ébène', sourceUrl: 'https://new-source.example.test', activity: 'Bois', location: 'Douala', trades: ['menuiserie'], revision: 0,
    });
    await prospects.review(second.id, adminId, 'verified', 0);
    const before = await db.getRepository(CompanyProspectRevision).count();
    const result = await prospects.findDuplicates({ name: ' SOCIETE EBENE ', sourceUrl: 'https://old-source.example.test/path' });
    expect(result.truncated).toBe(false);
    expect(result.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: first.id, reasons: ['name', 'previous_source'], status: 'pending' }),
      expect.objectContaining({ id: second.id, reasons: ['name'], status: 'verified' }),
    ]));
    const bySource = await prospects.findDuplicates({ sourceUrl: 'https://current-source.example.test/' });
    expect(bySource.items).toEqual([expect.objectContaining({ id: second.id, reasons: ['current_source'] })]);
    const excluded = await prospects.findDuplicates({ name: 'societe ebene', sourceUrl: '', excludeId: first.id });
    expect(excluded.items.map((item) => item.id)).toEqual([second.id]);
    const excludedUpperCase = await prospects.findDuplicates({ name: 'societe ebene', excludeId: first.id.toUpperCase() });
    expect(excludedUpperCase.items.map((item) => item.id)).toEqual([second.id]);
    expect(await prospects.findDuplicates({ name: '', sourceUrl: 'https://old-source.example.test/other' })).toEqual({ items: [], truncated: false });
    await expect(prospects.findDuplicates({ name: '', sourceUrl: '' })).rejects.toThrow('nom ou une source');
    await expect(prospects.findDuplicates({ sourceUrl: 'http://example.test' })).rejects.toThrow('HTTPS');
    await expect(prospects.findDuplicates({ name: 'Test', excludeId: 'not-a-uuid' })).rejects.toThrow('Identifiant');
    expect(await db.getRepository(CompanyProspectRevision).count()).toBe(before);
  });

  it('reports when possible duplicate results are truncated', async () => {
    const prospects = new CompanyProspectsService(db.getRepository(CompanyProspect), db.getRepository(Opportunity), db);
    await db.getRepository(CompanyProspect).save(Array.from({ length: 21 }, (_, index) => ({
      name: 'Prospect commun', sourceUrl: `https://limit-${index}.example.test/`, activity: 'Bois', trades: ['menuiserie'], createdById: adminId,
    })));
    const result = await prospects.findDuplicates({ name: 'prospect commun' });
    expect(result.items).toHaveLength(20);
    expect(result.truncated).toBe(true);
    await db.query(`UPDATE "company_prospects" SET "createdAt" = "createdAt" - interval '1 day' WHERE "sourceUrl" = $1`, ['https://limit-0.example.test/']);
    const ranked = await prospects.findDuplicates({ name: 'prospect commun', sourceUrl: 'https://limit-0.example.test/' });
    expect(ranked.items[0]).toMatchObject({ sourceUrl: 'https://limit-0.example.test/', reasons: ['name', 'current_source'] });
    expect(ranked.truncated).toBe(true);
  });

  it('records an optional source consultation date without inventing or transferring it to a new source', async () => {
    const prospects = new CompanyProspectsService(db.getRepository(CompanyProspect), db.getRepository(Opportunity), db);
    const details = {
      name: 'Source datée', sourceUrl: 'https://dated-source.example.test', activity: 'Bois',
      location: 'Douala', trades: ['menuiserie'], sourceObservedOn: '2020-02-29',
    };
    for (const invalid of ['2021-02-29', '0000-01-01', '9999-12-31', '2020-2-29', 123]) {
      await expect(prospects.create(adminId, { ...details, sourceObservedOn: invalid })).rejects.toThrow(/date de consultation/i);
    }
    const item = await prospects.create(adminId, details);
    expect(item.sourceObservedOn).toBe('2020-02-29');
    const { sourceObservedOn: _sourceObservedOn, ...withoutDate } = details;
    await prospects.update(item.id, adminId, { ...withoutDate, name: 'Nom corrigé', revision: 0 });
    expect((await db.getRepository(CompanyProspect).findOneByOrFail({ id: item.id })).sourceObservedOn).toBe('2020-02-29');
    await prospects.update(item.id, adminId, { ...withoutDate, name: 'Nom corrigé', sourceUrl: 'https://new-dated-source.example.test', revision: 1 });
    expect((await db.getRepository(CompanyProspect).findOneByOrFail({ id: item.id })).sourceObservedOn).toBeNull();
    await prospects.update(item.id, adminId, { ...withoutDate, name: 'Nom corrigé', sourceUrl: 'https://new-dated-source.example.test', sourceObservedOn: '2022-01-03', revision: 2 });
    expect(await prospects.revisions(item.id)).toMatchObject([
      { revision: 3, previousValues: { sourceObservedOn: null }, updatedValues: { sourceObservedOn: '2022-01-03' } },
      { revision: 2, previousValues: { sourceObservedOn: '2020-02-29' }, updatedValues: { sourceObservedOn: null } },
      { revision: 1, previousValues: { sourceObservedOn: '2020-02-29' }, updatedValues: { sourceObservedOn: '2020-02-29' } },
    ]);
  });
});
