import { describe, expect, it, vi } from 'vitest';
import { DistributionAgentService } from './distribution-agent.service.js';
import { FollowUpAgentService } from './follow-up-agent.service.js';
import { CATEGORY_KEYWORDS, inferCategory, QualificationAgentService } from './qualification-agent.service.js';

describe('ArtisanConnect agents', () => {
  it('recognizes every supported ArtisanConnect category', () => {
    expect(CATEGORY_KEYWORDS).toHaveLength(93);
    for (const { category, keywords } of CATEGORY_KEYWORDS) {
      expect(inferCategory(`J’ai besoin de ${keywords[0]} pour réaliser ce projet`), category).toBe(category);
    }
  });

  it('uses Cameroon-oriented aliases for common local requests', () => {
    const cases = [
      ['Je veux faire une installation de climatisation', 'froid'],
      ['Je cherche un carreleur pour poser les carreaux', 'maconnerie'],
      ['Nous voulons un groupe électrogène pour la boutique', 'maintenance_groupes_electrogenes'],
      ['Il faut réparer la machine à laver', 'electromenager'],
      ['Besoin d’une nounou pour garder les enfants', 'garde_enfants'],
      ['Cherche un artisan pour faire du ndop', 'tissage'],
    ] as const;
    for (const [description, category] of cases) {
      expect(inferCategory(description)).toBe(category);
    }
  });

  it('asks for missing qualification fields before creating a request', async () => {
    const customerRequests = { create: vi.fn() };
    const agent = new QualificationAgentService(customerRequests as never);

    await expect(agent.qualify('client-1', {
      city: 'Yaoundé',
      description: 'Travaux à réaliser dans une cuisine',
    })).resolves.toMatchObject({
      status: 'needs_information',
      missingFields: ['category'],
    });
    expect(customerRequests.create).not.toHaveBeenCalled();
  });

  it('infers a category and creates a qualified request', async () => {
    const request = { id: 'request-1', category: 'electricite' };
    const customerRequests = { create: vi.fn().mockResolvedValue(request) };
    const agent = new QualificationAgentService(customerRequests as never);

    await expect(agent.qualify('client-1', {
      city: 'Yaoundé',
      district: 'Yaoundé VII',
      neighborhood: 'Mendong',
      description: 'Installer une prise électrique dans une chambre',
    })).resolves.toMatchObject({
      status: 'ready',
      request,
      qualification: { category: 'electricite', city: 'Yaoundé', district: 'Yaoundé VII', neighborhood: 'Mendong' },
    });
    expect(customerRequests.create).toHaveBeenCalledWith('client-1', expect.objectContaining({
      category: 'electricite',
      city: 'Yaoundé',
      district: 'Yaoundé VII',
      neighborhood: 'Mendong',
    }));
  });

  it('delegates distribution to the customer-request workflow', async () => {
    const result = { success: true, contactedArtisanIds: ['artisan-1'] };
    const customerRequests = { distributeForAgent: vi.fn().mockResolvedValue(result) };
    const agent = new DistributionAgentService(customerRequests as never);

    await expect(agent.distribute({
      requestId: 'request-1',
      artisanIds: ['artisan-1'],
    })).resolves.toEqual(result);
    expect(customerRequests.distributeForAgent).toHaveBeenCalledWith('request-1', ['artisan-1']);
  });

  it('marks delivery and proposes a review invitation', async () => {
    const request = { id: 'request-1', status: 'in_progress' };
    const customerRequests = {
      markDelivered: vi.fn().mockResolvedValue(request),
      complete: vi.fn(),
    };
    const agent = new FollowUpAgentService(customerRequests as never);

    await expect(agent.followUp('artisan-1', {
      requestId: 'request-1',
      action: 'mark-delivered',
    })).resolves.toMatchObject({
      status: 'delivered',
      nextAction: 'invite-review',
      request,
    });
    expect(customerRequests.markDelivered).toHaveBeenCalledWith('artisan-1', 'request-1');
  });

  it('closes a request on client confirmation', async () => {
    const request = { id: 'request-1', status: 'completed' };
    const customerRequests = {
      markDelivered: vi.fn(),
      complete: vi.fn().mockResolvedValue(request),
    };
    const agent = new FollowUpAgentService(customerRequests as never);

    await expect(agent.followUp('client-1', {
      requestId: 'request-1',
      action: 'complete',
    })).resolves.toMatchObject({ status: 'completed', request });
    expect(customerRequests.complete).toHaveBeenCalledWith('client-1', 'request-1');
  });
});
