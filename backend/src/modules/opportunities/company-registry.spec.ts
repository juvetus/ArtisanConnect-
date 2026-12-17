import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompanyRegistryService } from './company-registry.service.js';
import { CompanyRegistryController } from './company-registry.controller.js';

const requestId = '12345678-1234-1234-1234-123456789012';

describe('CompanyRegistryService', () => {
  afterEach(() => vi.unstubAllGlobals());

  function service(enabled = true) {
    const prospects = { findOneBy: vi.fn().mockResolvedValue({ name: 'Société Exemple' }) };
    const config = new ConfigService({ TOPOGRAPH_ENABLED: enabled ? 'true' : 'false', TOPOGRAPH_API_KEY: 'test-key' });
    return new CompanyRegistryService(prospects as never, config);
  }

  it('searches only in Cameroon without changing prospect status', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: 'M123', legalName: 'SOCIETE EXEMPLE', countryCode: 'CM' }])));
    vi.stubGlobal('fetch', fetchMock);
    await expect(service().search(requestId)).resolves.toEqual([{ id: 'M123', legalName: 'SOCIETE EXEMPLE' }]);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin).toBe('https://api.topograph.co');
    expect(url.searchParams.get('country')).toBe('CM');
    expect(url.searchParams.get('query')).toBe('Société Exemple');
  });

  it('requires activation and approval before any potentially billable profile request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(service(false).search(requestId)).rejects.toThrow('non activé');
    await expect(service().profile('M123', false)).rejects.toThrow('Validation administrative');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles asynchronous results without treating a pending profile as verified', async () => {
    const pending = { request: { requestId, dataStatus: { dataPoints: { company: { status: 'in_progress' } } } } };
    const completed = { ...pending, request: { requestId, dataStatus: { dataPoints: { company: { status: 'succeeded' } } } },
      company: { id: 'M123', countryCode: 'CM', legalName: 'EXEMPLE', status: { active: true, localName: 'Actif' } } };
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(pending))).mockResolvedValueOnce(new Response(JSON.stringify(completed)));
    vi.stubGlobal('fetch', fetchMock);
    const registry = service();
    await expect(registry.profile('M123', true)).resolves.toEqual({ requestId, state: 'in_progress', company: null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ countryCode: 'CM', id: 'M123', dataPoints: ['company'], mode: 'verification' });
    await expect(registry.profileResult(requestId)).resolves.toMatchObject({ state: 'succeeded', company: { id: 'M123', active: true } });
  });

  it('fails explicitly on provider errors and malformed or foreign results', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'X', legalName: 'X', countryCode: 'FR' }])));
    vi.stubGlobal('fetch', fetchMock);
    await expect(service().search(requestId)).rejects.toThrow('HTTP 429');
    await expect(service().search(requestId)).rejects.toThrow('hors Cameroun');
  });

  it('denies non-admin access to registry operations', async () => {
    const registry = { search: vi.fn() };
    const module = await Test.createTestingModule({
      controllers: [CompanyRegistryController],
      providers: [{ provide: CompanyRegistryService, useValue: registry }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: { user?: { role: string } }, _res: unknown, next: () => void) => { req.user = { role: 'client' }; next(); });
    await app.init();
    try {
      await request(app.getHttpServer()).post(`/opportunities/admin/company-registry/search/${requestId}`).expect(403);
      await request(app.getHttpServer()).post('/opportunities/admin/company-registry/profile').send({ id: 'M123', approved: true }).expect(403);
      expect(registry.search).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
});
