import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ArtisanInvitation } from '../../entities/artisan-invitation.entity.js';
import { ArtisanProspect } from '../../entities/artisan-prospect.entity.js';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyInterest } from '../../entities/company-interest.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { ExternalGroupConnector } from '../../entities/external-group-connector.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { AdminAdvisorService } from './admin-advisor.service.js';

const schema = `advisor_test_${randomUUID().replaceAll('-', '')}`;

describe.skipIf(process.env.ADMIN_ADVISOR_INTEGRATION !== 'true')('admin advisor on isolated PostgreSQL', () => {
  let db: DataSource;
  let advisor: AdminAdvisorService;
  let schemaCreated = false;

  beforeAll(async () => {
    if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_DATABASE !== 'advisor_test') throw new Error('Tests require the isolated local advisor_test database');
    db = new DataSource({
      type: 'postgres', host: '127.0.0.1', port: Number(process.env.DB_PORT), username: 'postgres',
      password: process.env.DB_PASSWORD, database: 'advisor_test', schema,
      entities: [ArtisanInvitation, ArtisanProspect, ArtisanSourceLead, CompanyInterest, CompanyProspect, ExternalGroupConnector, ExternalGroupProposal, Opportunity, ProspectingWhatsAppMessage],
      synchronize: false, extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    await db.synchronize();
    const connectorRepo = db.getRepository(ExternalGroupConnector);
    const connector = await connectorRepo.save(connectorRepo.create({ platform: 'google' }));
    const proposalRepo = db.getRepository(ExternalGroupProposal);
    const proposal = await proposalRepo.save(proposalRepo.create({ connectorId: connector.id, platform: 'google', externalId: 'group', name: 'Group', url: 'https://example.test/', reason: 'test' }));
    const artisanRepo = db.getRepository(ArtisanProspect);
    await artisanRepo.save(artisanRepo.create({ name: 'Candidature', email: 'test@example.test', trade: 'menuiserie', region: 'Douala', sourceProposalId: proposal.id, sourceGroupName: 'Group', sourceGroupUrl: 'https://example.test/', emailConsentAt: new Date(), status: 'pending' }));
    await artisanRepo.save(artisanRepo.create({ name: 'Refusée', email: 'rejected@example.test', trade: 'menuiserie', region: 'Douala', sourceProposalId: proposal.id, sourceGroupName: 'Group', sourceGroupUrl: 'https://example.test/', emailConsentAt: new Date(), status: 'rejected' }));
    const sourceRepo = db.getRepository(ArtisanSourceLead);
    const adminId = randomUUID();
    await sourceRepo.save(sourceRepo.create({ name: 'Source artisan', kind: 'artisan', source: 'sigemib', sourceKey: '1', sourceUrl: 'https://example.test/', activity: 'menuiserie', location: 'Douala', createdById: adminId }));
    await sourceRepo.save(sourceRepo.create({ name: 'Village', kind: 'village', source: 'minpmeesa', sourceKey: '2', sourceUrl: 'https://example.test/', activity: 'menuiserie', location: 'Douala', createdById: adminId }));
    const companyRepo = db.getRepository(CompanyProspect);
    await companyRepo.save(companyRepo.create({ name: 'Entreprise vérifiée', sourceUrl: 'https://example.test/company', activity: 'menuiserie', trades: ['menuiserie'], location: 'Douala', status: 'verified', contactEmail: 'contact@example.test', createdById: adminId }));
    await companyRepo.save(companyRepo.create({ name: 'Entreprise rejetée', sourceUrl: 'https://example.test/rejected', activity: 'menuiserie', trades: ['menuiserie'], location: 'Douala', status: 'rejected', createdById: adminId }));
    const interestRepo = db.getRepository(CompanyInterest);
    await interestRepo.save(interestRepo.create({ name: 'Demande active', activity: 'menuiserie', location: 'Douala', trades: ['menuiserie'], sourceProposalId: proposal.id, consentVersion: '1', withdrawalTokenHash: 'test', emailConsentAt: new Date() }));
    await interestRepo.save(interestRepo.create({ name: 'Demande retirée', activity: 'menuiserie', location: 'Douala', trades: ['menuiserie'], sourceProposalId: proposal.id, consentVersion: '1', withdrawalTokenHash: 'test2', withdrawnAt: new Date() }));
    const noticeRepo = db.getRepository(Opportunity);
    const notice = { source: 'manual' as const, sourceUrl: 'https://example.test/', title: 'Avis actif', trades: ['menuiserie'], location: 'Douala', status: 'published' as const };
    await noticeRepo.save(noticeRepo.create({ ...notice, externalId: 'active', deadline: new Date(Date.now() + 86400000) }));
    await noticeRepo.save(noticeRepo.create({ ...notice, title: 'Avis expiré', externalId: 'expired', deadline: new Date(Date.now() - 86400000) }));
    const messages = db.getRepository(ProspectingWhatsAppMessage);
    const message = { senderId: '237600000000', messageType: 'text', text: 'oui', classification: 'interested' as const, receivedAt: new Date() };
    await messages.save(messages.create({ ...message, providerMessageId: 'pending' }));
    await messages.save(messages.create({ ...message, providerMessageId: 'replied', replyStatus: 'submitted' }));
    advisor = new AdminAdvisorService(artisanRepo, sourceRepo, interestRepo, companyRepo, noticeRepo, messages, {} as never, new ConfigService({ PROSPECTING_WHATSAPP_ENABLED: 'true' }));
  }, 60000);

  afterAll(async () => {
    if (schemaCreated) await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    if (db?.isInitialized) await db.destroy();
  });

  it('uses persisted records and excludes rejected, withdrawn, expired, villages and replied messages', async () => {
    const priority = await advisor.answer('Quels artisans et entreprises contacter en priorité ?');
    expect(priority.items.map((item) => item.title)).toEqual(expect.arrayContaining(['Candidature', 'Demande active', 'Entreprise vérifiée', 'Source artisan']));
    expect(priority.items.map((item) => item.title)).not.toEqual(expect.arrayContaining(['Refusée', 'Demande retirée', 'Entreprise rejetée', 'Village']));
    const matches = await advisor.answer('Quelles opportunités correspondent aux profils ?');
    expect(matches.items).toHaveLength(3);
    expect(matches.items.every((item) => item.title.includes('Avis actif'))).toBe(true);
    const followups = await advisor.answer('Quels prospects intéressés attendent un suivi ?');
    expect(followups.items).toHaveLength(1);
  });
});
