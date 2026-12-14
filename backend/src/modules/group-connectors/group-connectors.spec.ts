import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { GroupConnectorsService } from './group-connectors.service.js';
import { MetaGroupAdapter } from './meta-group-adapter.js';
import { WhatsAppGroupAdapter } from './whatsapp-group-adapter.js';
import { LinkedInOrganizationAdapter } from './linkedin-organization-adapter.js';
import { GoogleGroupAdapter } from './google-group-adapter.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function repository() {
  return {
    find: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn((value) => value),
    save: vi.fn(async (value) => value),
  } as never as { find: ReturnType<typeof vi.fn>; findOne: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
}

describe('GroupConnectorsService', () => {
  let connectors: ReturnType<typeof repository>;
  let proposals: ReturnType<typeof repository>;
  let meta: { search: ReturnType<typeof vi.fn> };
  let whatsapp: { search: ReturnType<typeof vi.fn>; sendMessage: ReturnType<typeof vi.fn> };
  let linkedin: { search: ReturnType<typeof vi.fn>; sendPost: ReturnType<typeof vi.fn> };
  let google: { search: ReturnType<typeof vi.fn> };
  let service: GroupConnectorsService;

  beforeEach(() => {
    connectors = repository();
    proposals = repository();
    meta = { search: vi.fn() };
    whatsapp = { search: vi.fn(), sendMessage: vi.fn() };
    linkedin = { search: vi.fn(), sendPost: vi.fn() };
    google = { search: vi.fn() };
    const config = new ConfigService({
      META_ACCESS_TOKEN: 'test-token',
      WHATSAPP_ACCESS_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: 'phone-id',
      LINKEDIN_ACCESS_TOKEN: 'test-token',
      LINKEDIN_ORGANIZATION_VANITY: 'artisanconnect',
      GOOGLE_ACCESS_TOKEN: 'test-token',
      GOOGLE_WORKSPACE_DOMAIN: 'artisanconnect.cm',
    });
    service = new GroupConnectorsService(config, meta as never, whatsapp as never, linkedin as never, google as never, connectors as never, proposals as never);
  });

  it('enables Meta and stores normalized search settings', async () => {
    const connector = { id: 'connector-meta', platform: 'meta', enabled: false, keywords: [], region: null };
    connectors.find.mockResolvedValue([connector]);
    connectors.findOne.mockResolvedValue(connector);

    await expect(service.configure('meta', {
      enabled: true,
      keywords: ['artisanat', 'artisanat', ' Yaoundé '],
      region: 'Yaoundé',
    })).resolves.toMatchObject({
      enabled: true,
      keywords: ['artisanat', 'Yaoundé'],
      region: 'Yaoundé',
    });
  });

  it('enables WhatsApp Groups with its required credentials', async () => {
    const connector = { id: 'connector-whatsapp', platform: 'whatsapp', enabled: false, keywords: [], region: null };
    connectors.find.mockResolvedValue([connector]);
    connectors.findOne.mockResolvedValue(connector);

    await expect(service.configure('whatsapp', {
      enabled: true,
      keywords: ['artisans'],
      region: 'Yaoundé',
    })).resolves.toMatchObject({ enabled: true, keywords: ['artisans'], region: 'Yaoundé' });
  });

  it('enables LinkedIn with its organization page credentials', async () => {
    const connector = { id: 'connector-linkedin', platform: 'linkedin', enabled: false, keywords: [], region: null };
    connectors.find.mockResolvedValue([connector]);
    connectors.findOne.mockResolvedValue(connector);

    await expect(service.configure('linkedin', {
      enabled: true,
      keywords: ['artisanat'],
      region: 'Cameroun',
    })).resolves.toMatchObject({ enabled: true, keywords: ['artisanat'], region: 'Cameroun' });
  });

  it('enables Google Groups with Workspace domain credentials', async () => {
    const connector = { id: 'connector-google', platform: 'google', enabled: false, keywords: [], region: null };
    connectors.find.mockResolvedValue([connector]);
    connectors.findOne.mockResolvedValue(connector);

    await expect(service.configure('google', {
      enabled: true,
      keywords: ['artisans'],
      region: 'Cameroun',
    })).resolves.toMatchObject({ enabled: true, keywords: ['artisans'], region: 'Cameroun' });
  });

  it('searches authorized Meta groups and persists proposals', async () => {
    const connector = { id: 'connector-meta', platform: 'meta', enabled: true, keywords: ['artisanat'], region: 'Yaoundé' };
    connectors.find.mockResolvedValue([connector]);
    connectors.findOne.mockResolvedValue(connector);
    proposals.findOne.mockResolvedValue(null);
    meta.search.mockResolvedValue([{
      platform: 'meta',
      externalId: 'group-1',
      name: 'Artisans de Yaoundé',
      url: 'https://www.facebook.com/groups/group-1',
      description: 'Groupe pour les artisans',
      region: 'Yaoundé',
      relevanceScore: 85,
      reason: 'Correspondance: artisanat',
    }]);

    await expect(service.search('meta')).resolves.toMatchObject({ count: 1 });
    expect(proposals.save).toHaveBeenCalledWith(expect.objectContaining({
      connectorId: 'connector-meta',
      externalId: 'group-1',
    }));
  });

  it('requires approval before preparing a request', async () => {
    const proposal = {
      id: 'proposal-1',
      status: 'approved',
      requestMessage: null,
      reviewedBy: null,
      requestPreparedAt: null,
    };
    proposals.findOne.mockResolvedValue(proposal);

    await expect(service.prepareRequest('proposal-1', 'admin-1', 'Bonjour, demande ArtisanConnect')).resolves.toMatchObject({
      status: 'request_prepared',
      requestMessage: 'Bonjour, demande ArtisanConnect',
      reviewedBy: 'admin-1',
    });
  });

  it('does not allow preparing a proposed group before approval', async () => {
    proposals.findOne.mockResolvedValue({ id: 'proposal-1', status: 'proposed' });
    await expect(service.prepareRequest('proposal-1', 'admin-1', 'Bonjour')).rejects.toThrow('approuvée');
  });

  it('marks a prepared request as sent only after administrator confirmation', async () => {
    const proposal = { id: 'proposal-1', status: 'request_prepared', reviewedBy: null, requestSentAt: null };
    proposals.findOne.mockResolvedValue(proposal);
    await expect(service.markRequestSent('proposal-1', 'admin-1')).resolves.toMatchObject({
      status: 'request_sent',
      reviewedBy: 'admin-1',
    });

  });

  it('forces WhatsApp requests through the official send endpoint', async () => {
    proposals.findOne.mockResolvedValue({
      id: 'proposal-whatsapp',
      platform: 'whatsapp',
      status: 'request_prepared',
    });
    await expect(service.markRequestSent('proposal-whatsapp', 'admin-1')).rejects.toThrow('envoi officiel de la plateforme');
  });

  it('sends a prepared WhatsApp request only after administrator confirmation', async () => {
    const proposal = {
      id: 'proposal-whatsapp',
      platform: 'whatsapp',
      externalId: 'group-id',
      status: 'request_prepared',
      requestMessage: 'Bonjour au groupe',
      reviewedBy: null,
      requestSentAt: null,
    };
    proposals.findOne.mockResolvedValue(proposal);
    await expect(service.sendRequest('proposal-whatsapp', 'admin-1')).resolves.toMatchObject({
      status: 'request_sent',
      reviewedBy: 'admin-1',
    });

    expect(whatsapp.sendMessage).toHaveBeenCalledWith('group-id', 'Bonjour au groupe');
  });

  it('publishes a prepared LinkedIn request only after administrator confirmation', async () => {
    const proposal = {
      id: 'proposal-linkedin',
      platform: 'linkedin',
      externalId: '12345',
      status: 'request_prepared',
      requestMessage: 'Publication ArtisanConnect',
      reviewedBy: null,
      requestSentAt: null,
    };
    proposals.findOne.mockResolvedValue(proposal);
    await expect(service.sendRequest('proposal-linkedin', 'admin-1')).resolves.toMatchObject({
      status: 'request_sent',
      reviewedBy: 'admin-1',
    });
    expect(linkedin.sendPost).toHaveBeenCalledWith('12345', 'Publication ArtisanConnect');
  });
});

describe('MetaGroupAdapter', () => {
  it('uses the official Graph API and filters authorized groups locally', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: '1', name: 'Artisans de Yaoundé', description: 'Artisanat camerounais', link: 'https://facebook.com/groups/1' },
          { id: '2', name: 'Football', description: 'Supporters', link: 'https://facebook.com/groups/2' },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new MetaGroupAdapter(new ConfigService({
      META_ACCESS_TOKEN: 'test-token',
      META_GRAPH_API_VERSION: 'v27.0',
    }));

    await expect(adapter.search({ keywords: ['artisanat'], region: 'Yaoundé' })).resolves.toEqual([
      expect.objectContaining({
        externalId: '1',
        name: 'Artisans de Yaoundé',
        relevanceScore: 65,
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ href: 'https://graph.facebook.com/v27.0/me/groups?fields=id%2Cname%2Cdescription%2Clink%2Cprivacy&limit=100' }),
      expect.objectContaining({ headers: { Authorization: 'Bearer test-token' } }),
    );
  });
});

describe('WhatsAppGroupAdapter', () => {
  it('lists active groups for the configured business number and gets invite links', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { groups: [{ id: 'group-1', subject: 'Artisans de Yaoundé', created_at: '1700000000' }] },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ invite_link: 'https://chat.whatsapp.com/group-1' }),
      });

    vi.stubGlobal('fetch', fetchMock);
    const adapter = new WhatsAppGroupAdapter(new ConfigService({
      WHATSAPP_ACCESS_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: 'phone-id',
      WHATSAPP_GRAPH_API_VERSION: 'v27.0',
    }));

    await expect(adapter.search({ keywords: ['artisan'], region: 'Yaoundé' })).resolves.toEqual([
      expect.objectContaining({
        externalId: 'group-1',
        name: 'Artisans de Yaoundé',
        url: 'https://chat.whatsapp.com/group-1',
      }),
    ]);
    expect(fetchMock).toHaveBeenNthCalledWith(1,
      expect.objectContaining({ href: 'https://graph.facebook.com/v27.0/phone-id/groups?limit=25' }),
      expect.objectContaining({ headers: { Authorization: 'Bearer test-token' } }),
    );
  });

  describe('LinkedInOrganizationAdapter', () => {
    it('looks up the configured company page through the official organization API', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          elements: [{
            id: 12345,
            vanityName: 'artisanconnect',
            localizedName: 'ArtisanConnect',
            localizedDescription: 'Artisans du Cameroun',
            locations: [{ city: 'Yaoundé' }],
          }],
        }),
      });

      vi.stubGlobal('fetch', fetchMock);
      const adapter = new LinkedInOrganizationAdapter(new ConfigService({
        LINKEDIN_ACCESS_TOKEN: 'test-token',
        LINKEDIN_ORGANIZATION_VANITY: 'artisanconnect',
        LINKEDIN_API_VERSION: '202611',
      }));

      await expect(adapter.search({ keywords: ['artisan'], region: 'Yaoundé' })).resolves.toEqual([
        expect.objectContaining({
          platform: 'linkedin',
          externalId: '12345',
          name: 'ArtisanConnect',
          url: 'https://www.linkedin.com/company/artisanconnect',
        }),
      ]);
      expect(fetchMock).toHaveBeenCalledWith(
        expect.objectContaining({ href: 'https://api.linkedin.com/rest/organizations?q=vanityName&vanityName=artisanconnect' }),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
            'Linkedin-Version': '202611',
            'X-Restli-Protocol-Version': '2.0.0',
          }),
        }),
      );
    });

    it('publishes a post to the configured organization page', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
      vi.stubGlobal('fetch', fetchMock);
      const adapter = new LinkedInOrganizationAdapter(new ConfigService({
        LINKEDIN_ACCESS_TOKEN: 'test-token',
        LINKEDIN_ORGANIZATION_VANITY: 'artisanconnect',
        LINKEDIN_API_VERSION: '202611',
      }));

      await adapter.sendPost('12345', 'Publication ArtisanConnect');
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.linkedin.com/rest/posts',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"author":"urn:li:organization:12345"'),
        }),
      );
    });
  });

  it('sends a text message to a group through the official recipient_type group endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ messages: [{ id: 'message-1' }] }) });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new WhatsAppGroupAdapter(new ConfigService({
      WHATSAPP_ACCESS_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: 'phone-id',
      WHATSAPP_GRAPH_API_VERSION: 'v27.0',
    }));

    await adapter.sendMessage('group-1', 'Bonjour au groupe');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.facebook.com/v27.0/phone-id/messages',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"recipient_type":"group"'),
      }),
    );
  });
});

describe('GoogleGroupAdapter', () => {
  it('lists groups from the configured Workspace domain', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        groups: [{
          id: 'group-1',
          email: 'artisans@artisanconnect.cm',
          name: 'Artisans Cameroun',
          description: 'Groupe artisans',
          directMembersCount: '42',
        }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new GoogleGroupAdapter(new ConfigService({
      GOOGLE_ACCESS_TOKEN: 'test-token',
      GOOGLE_WORKSPACE_DOMAIN: 'artisanconnect.cm',
    }));

    await expect(adapter.search({ keywords: ['artisan'], region: 'Cameroun' })).resolves.toEqual([
      expect.objectContaining({
        platform: 'google',
        externalId: 'group-1',
        name: 'Artisans Cameroun',
        url: 'https://groups.google.com/g/artisans%40artisanconnect.cm',
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        href: 'https://admin.googleapis.com/admin/directory/v1/groups?domain=artisanconnect.cm&maxResults=200&query=name%3A%27artisan%27',
      }),
      expect.objectContaining({ headers: { Authorization: 'Bearer test-token' } }),
    );
  });

  it('lists all domain groups when no keyword is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ groups: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new GoogleGroupAdapter(new ConfigService({
      GOOGLE_ACCESS_TOKEN: 'test-token',
      GOOGLE_WORKSPACE_DOMAIN: 'artisanconnect.cm',
    }));

    await expect(adapter.search({ keywords: [], region: 'Cameroun' })).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        href: 'https://admin.googleapis.com/admin/directory/v1/groups?domain=artisanconnect.cm&maxResults=200',
      }),
      expect.any(Object),
    );
  });
});
