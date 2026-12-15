import { describe, expect, it, vi } from 'vitest';
import { InstitutionsService } from './institutions.service.js';

function createService() {
  const users = {
    findOne: vi.fn(),
    find: vi.fn(),
  };
  const formalizations = {
    findOne: vi.fn(),
    find: vi.fn(),
    create: vi.fn((value) => value),
    save: vi.fn(async (value) => value),
  };
  const shops = { find: vi.fn() };
  const services = { find: vi.fn() };
  const partnershipRequests = {
    create: vi.fn((value) => value),
    save: vi.fn(async (value) => value),
    find: vi.fn(),
    findOne: vi.fn(),
  };
  const notifications = { notifyAdmins: vi.fn().mockResolvedValue(undefined) };
  const service = new InstitutionsService(
    users as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    formalizations as never,
    {} as never,
    shops as never,
    services as never,
    partnershipRequests as never,
    notifications as never,
  );
  return { service, users, formalizations, shops, services, partnershipRequests, notifications };
}

describe('InstitutionsService formalization documents', () => {
  it('updates the existing formalization document URLs', async () => {
    const { service, formalizations } = createService();
    const record = { id: 'formalization-1', documentsUrl: '["old"]' };
    formalizations.findOne.mockResolvedValue(record);

    await expect(service.updateMyFormalizationDocuments('artisan-1', [
      'https://example.test/rccm.pdf',
      'https://example.test/niu.png',
    ])).resolves.toMatchObject({
      documentsUrl: JSON.stringify([
        'https://example.test/rccm.pdf',
        'https://example.test/niu.png',
      ]),
    });
  });

  it('creates a draft formalization record when documents are added first', async () => {
    const { service, users, formalizations } = createService();
    formalizations.findOne.mockResolvedValue(null);
    users.findOne.mockResolvedValue({ id: 'artisan-1', name: 'Atelier Test', email: 'test@example.test' });

    await expect(service.updateMyFormalizationDocuments('artisan-1', [
      'https://example.test/carte.pdf',
    ])).resolves.toMatchObject({
      businessName: 'Atelier Test',
      status: 'draft',
      progress: 0,
      documentsUrl: JSON.stringify(['https://example.test/carte.pdf']),
    });
  });

  it('rejects more than five document URLs', async () => {
    const { service } = createService();
    await expect(service.updateMyFormalizationDocuments('artisan-1', [
      'https://example.test/1',
      'https://example.test/2',
      'https://example.test/3',
      'https://example.test/4',
      'https://example.test/5',
      'https://example.test/6',
    ])).rejects.toThrow('jusqu’à 5');
  });

  it('includes admin-added partners whose isDemo value is null', async () => {
    const { service, users } = createService();
    users.find.mockResolvedValue([{
      id: 'partner-1',
      name: 'Tekou Digital',
      city: 'Yaoundé',
      district: null,
    }]);

    await expect(service.listPartners()).resolves.toEqual([
      expect.objectContaining({ id: 'partner-1', name: 'Tekou Digital' }),
    ]);
    expect(users.find).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.arrayContaining([
        expect.objectContaining({ isDemo: false }),
        expect.objectContaining({ isDemo: expect.any(Object) }),
      ]),
    }));
  });

  it('creates a partnership request for admin review', async () => {
    const { service, partnershipRequests } = createService();
    partnershipRequests.save.mockResolvedValueOnce({ id: 'request-1' });
    await expect(service.createPartnershipRequest({
      organizationName: 'Association Test',
      contactName: 'Awa',
      email: 'awa@example.test',
      phone: '+237699000001',
      city: 'Yaoundé',
      district: 'Yaoundé I',
      message: 'Nous souhaitons accompagner les artisans locaux dans leur développement.',
    })).resolves.toMatchObject({
      success: true,
      requestId: 'request-1',
    });

    expect(partnershipRequests.save).toHaveBeenCalledWith(expect.objectContaining({
      organizationName: 'Association Test',
      status: 'pending',
    }));
  });

  it('reviews a partnership request with admin identity and notes', async () => {
    const { service, partnershipRequests } = createService();
    const request = {
      id: 'request-1',
      status: 'pending',
      adminNotes: null,
      reviewedById: null,
      reviewedAt: null,
    };
    partnershipRequests.findOne.mockResolvedValue(request);

    await expect(service.reviewPartnershipRequest(
      'admin-1',
      'request-1',
      'approved',
      'Partenariat accepté',
    )).resolves.toMatchObject({
      status: 'approved',
      adminNotes: 'Partenariat accepté',
      reviewedById: 'admin-1',
    });
  });

  it('adds complete shop and service details to each formalization profile', async () => {
    const { service, formalizations, shops, services } = createService();
    formalizations.find.mockResolvedValue([{
      id: 'formalization-1',
      businessName: 'Atelier Test',
      artisan: {
        id: 'artisan-1',
        name: 'Awa',
        email: 'awa@example.test',
        phone: '+237699000001',
        city: 'Yaoundé',
        hasRccm: true,
      },
    }]);
    shops.find.mockResolvedValue([{ id: 'shop-1', sellerId: 'artisan-1', name: 'Boutique Awa', status: 'active' }]);
    services.find.mockResolvedValue([{ id: 'service-1', artisan: { id: 'artisan-1' }, title: 'Menuiserie sur mesure', status: 'approved' }]);

    await expect(service.listFormalizations()).resolves.toEqual([
      expect.objectContaining({
        artisanProfile: expect.objectContaining({
          id: 'artisan-1',
          phone: '+237699000001',
          shops: [expect.objectContaining({ id: 'shop-1' })],
          services: [expect.objectContaining({ id: 'service-1' })],
        }),
      }),
    ]);
  });
});
