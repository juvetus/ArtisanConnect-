import 'reflect-metadata';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { CompanyProspectsService } from '../opportunities/company-prospects.service.js';
import { CCIMA_SOURCE } from '../opportunities/ccima-import.service.js';
import { AgentsController } from './agents.controller.js';
import { DistributionAgentService } from './distribution-agent.service.js';
import { FollowUpAgentService } from './follow-up-agent.service.js';
import { ProspectingAgentService, suggestProspectTrades } from './prospecting-agent.service.js';
import { QualificationAgentService } from './qualification-agent.service.js';

describe('prospecting agent', () => {
  it('suggests only supported trades from whole keywords in the activity', () => {
    expect(suggestProspectTrades('Menuiserie et sculpture sur bois', true)).toEqual([
      { trade: 'menuiserie', evidence: ['menuiserie', 'bois'] },
    ]);
    expect(suggestProspectTrades('Sculpture sur bois', false)).toEqual(expect.arrayContaining([
      { trade: 'sculpture', evidence: ['sculpture'] },
      { trade: 'menuiserie', evidence: ['bois'] },
    ]));
    expect(suggestProspectTrades('aucune information', true)).toEqual([]);
    expect(suggestProspectTrades('portefeuille', true)).toEqual([]);
  });

  it('treats villages as partners and reports possible duplicates without disclosing contacts', async () => {
    const artisans = {
      findOne: vi.fn().mockResolvedValue({ id: 'a', kind: 'village', name: 'Village Étoile', location: 'Douala', activity: 'menuiserie', contactPhone: 'private' }),
      find: vi.fn().mockResolvedValue([
        { id: 'a', name: 'Village Étoile', location: 'Douala', kind: 'village' },
        { id: 'b', name: 'village etoile', location: 'DOUALA', kind: 'village' },
        { id: 'c', name: 'Village Etoile', location: '', kind: 'village' },
      ]),
    };
    const executions = { record: vi.fn().mockResolvedValue(undefined) };
    const agent = new ProspectingAgentService(artisans as never, {} as never, {} as never, executions as never);

    await expect(agent.analyze('artisan', 'a')).resolves.toEqual({
      subject: 'village', trades: [],
      duplicates: [
        { id: 'b', name: 'village etoile', location: 'DOUALA', reasons: ['name', 'location'] },
        { id: 'c', name: 'Village Etoile', location: '', reasons: ['name'] },
      ],
      truncated: false,
    });
    expect(artisans.find).toHaveBeenCalledWith(expect.objectContaining({ where: { kind: 'village' } }));
    expect(executions.record).toHaveBeenCalledWith({
      agent: 'prospecting', trigger: 'admin', outcome: 'review_required', automatic: false,
      details: { subject: 'village', tradeCount: 0, duplicateCount: 2, truncated: false },
    });
  });

  it('uses the existing company duplicate checks and leaves suggestions for review', async () => {
    const companies = { findOne: vi.fn().mockResolvedValue({ name: 'Entreprise A', activity: 'Menuiserie', sourceUrl: 'https://example.test/' }) };
    const companyProspects = { findDuplicates: vi.fn().mockResolvedValue({ items: [{ id: 'b', name: 'Entreprise A', location: 'Douala', reasons: ['name'], status: 'pending' }], truncated: true }) };
    const executions = { record: vi.fn().mockResolvedValue(undefined) };
    const agent = new ProspectingAgentService({} as never, companies as never, companyProspects as never, executions as never);

    await expect(agent.analyze('company', 'a')).resolves.toEqual({
      subject: 'company', trades: [{ trade: 'menuiserie', evidence: ['menuiserie'] }],
      duplicates: [{ id: 'b', name: 'Entreprise A', location: 'Douala', reasons: ['name'] }], truncated: true,
    });

    expect(companyProspects.findDuplicates).toHaveBeenCalledWith({ name: 'Entreprise A', sourceUrl: 'https://example.test/', excludeId: 'a' });
    expect(executions.record).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'review_required', automatic: false }));
  });

  it('does not treat the shared CCIMA directory URL as a duplicate', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const companies = {
      findOne: vi.fn().mockResolvedValue({ name: 'Société A', activity: 'Bois', sourceUrl: CCIMA_SOURCE }),
      find: vi.fn().mockResolvedValue([
        { id, name: 'Société A', location: 'Douala', sourceUrl: CCIMA_SOURCE, status: 'pending' },
        { id: 'b', name: 'Société B', location: '', sourceUrl: CCIMA_SOURCE, status: 'pending' },
        { id: 'c', name: 'Societe A', location: '', sourceUrl: CCIMA_SOURCE, status: 'pending' },
      ]),
    };
    const companyProspects = new CompanyProspectsService(companies as never, {} as never, {} as never);
    const executions = { record: vi.fn().mockResolvedValue(undefined) };
    const agent = new ProspectingAgentService({} as never, companies as never, companyProspects, executions as never);
    await expect(agent.analyze('company', id)).resolves.toMatchObject({
      duplicates: [{ id: 'c', name: 'Societe A', reasons: ['name'] }], truncated: false,
    });
  });

  it('rejects missing records and propagates logging errors', async () => {
    const companies = { findOne: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ name: 'A', activity: '', sourceUrl: 'https://example.test/' }) };
    const companyProspects = { findDuplicates: vi.fn().mockResolvedValue({ items: [], truncated: false }) };
    const executions = { record: vi.fn().mockRejectedValue(new Error('logging failed')) };
    const agent = new ProspectingAgentService({} as never, companies as never, companyProspects as never, executions as never);
    await expect(agent.analyze('company', 'missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(agent.analyze('company', 'a')).rejects.toThrow('logging failed');
  });

  it('requires an administrator and rejects invalid prospect types', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AgentsController.prototype.analyzeProspect)).toContain(AdminGuard);
    const context = (role: string) => ({ switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }) });
    expect(() => new AdminGuard().canActivate(context('artisan') as never)).toThrow(ForbiddenException);
    expect(new AdminGuard().canActivate(context('admin') as never)).toBe(true);
    const controller = new AgentsController({} as never, {} as never, {} as never, {} as never, {} as never);
    expect(() => controller.analyzeProspect('other', 'id')).toThrow(BadRequestException);
  });

  it('enforces access and validates identifiers on the actual HTTP route', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const artisans = {
      findOne: vi.fn().mockResolvedValue({ id, name: 'Artisan Test', kind: 'artisan', location: 'Douala', activity: 'Travail du bois', contactEmail: 'private@example.test' }),
      find: vi.fn().mockResolvedValue([]),
    };
    const executions = { record: vi.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      controllers: [AgentsController],
      providers: [
        ProspectingAgentService,
        { provide: getRepositoryToken(ArtisanSourceLead), useValue: artisans },
        { provide: getRepositoryToken(CompanyProspect), useValue: {} },
        { provide: CompanyProspectsService, useValue: {} },
        { provide: AgentExecutionsService, useValue: executions },
        { provide: QualificationAgentService, useValue: {} },
        { provide: DistributionAgentService, useValue: {} },
        { provide: FollowUpAgentService, useValue: {} },
      ],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string }; headers: { 'x-test-role'?: string } }, _res: unknown, next: () => void) => {
      req.user = { role: req.headers['x-test-role'] ?? 'artisan' };
      next();
    });
    await app.init();
    try {
      const base = '/agents/prospecting';
      await request(app.getHttpServer()).post(`${base}/artisan/${id}`).expect(403);
      await request(app.getHttpServer()).post(`${base}/artisan/invalid`).set('x-test-role', 'admin').expect(400);
      await request(app.getHttpServer()).post(`${base}/unknown/${id}`).set('x-test-role', 'admin').expect(400);
      const response = await request(app.getHttpServer()).post(`${base}/artisan/${id}`).set('x-test-role', 'admin').expect(201);
      expect(response.body).toEqual({ subject: 'artisan', trades: [{ trade: 'menuiserie', evidence: ['bois'] }], duplicates: [], truncated: false });
      expect(JSON.stringify(response.body)).not.toContain('private@example.test');
      expect(artisans.findOne).toHaveBeenCalledWith({ where: { id }, select: { name: true, kind: true, location: true, activity: true } });
      expect(executions.record).toHaveBeenCalledTimes(1);
    } finally { await app.close(); }
  });
});
