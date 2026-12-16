import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtisanProspectsService } from './artisan-prospects.service.js';

function repository() {
  return {
    find: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn((value) => value),
    save: vi.fn(async (value) => ({ id: 'prospect-1', ...value })),
  } as never as {
    find: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
}

describe('ArtisanProspectsService', () => {
  let prospects: ReturnType<typeof repository>;
  let groupProposals: ReturnType<typeof repository>;
  let invitations: { create: ReturnType<typeof vi.fn> };
  let service: ArtisanProspectsService;

  beforeEach(() => {
    prospects = repository();
    groupProposals = repository();
    invitations = { create: vi.fn() };
    service = new ArtisanProspectsService(prospects as never, groupProposals as never, invitations as never);
  });

  it('stores an applicant only when the linked group recruitment message was sent', async () => {
    const proposal = {
      id: '4e6a3b44-4664-4e8f-a5cf-bd7a09d198be',
      name: 'Artisans de Yaoundé',
      url: 'https://facebook.com/groups/artisans',
      status: 'request_sent',
    };
    groupProposals.findOne.mockResolvedValue(proposal);
    prospects.findOne.mockResolvedValue(null);

    await expect(service.submit({
      name: '  Amina  ',
      email: ' AMINA@example.com ',
      trade: ' Tissage ',
      region: ' Yaoundé ',
      sourceProposalId: proposal.id,
      emailConsent: true,
    })).resolves.toEqual({ id: 'prospect-1', status: 'pending' });

    expect(prospects.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Amina',
      email: 'amina@example.com',
      trade: 'Tissage',
      region: 'Yaoundé',
      sourceProposalId: proposal.id,
      sourceGroupName: proposal.name,
      sourceGroupUrl: proposal.url,
      whatsappOptIn: false,
      phone: null,
    }));
  });

  it('does not accept a lead before the administrator confirms the recruitment message was sent', async () => {
    groupProposals.findOne.mockResolvedValue({
      id: '4e6a3b44-4664-4e8f-a5cf-bd7a09d198be',
      status: 'request_prepared',
    });

    await expect(service.submit({
      name: 'Amina',
      email: 'amina@example.com',
      trade: 'Tissage',
      region: 'Yaoundé',
      sourceProposalId: '4e6a3b44-4664-4e8f-a5cf-bd7a09d198be',
      emailConsent: true,
    })).rejects.toThrow('n’est plus actif');
    expect(prospects.save).not.toHaveBeenCalled();
  });

  it('sends an invitation only after admin approval and carries WhatsApp opt-in', async () => {
    prospects.findOne.mockResolvedValue({
      id: 'prospect-1',
      status: 'pending',
      name: 'Amina',
      email: 'amina@example.com',
      phone: '+237600000000',
      whatsappOptIn: true,
      invitationId: null,
    });
    invitations.create.mockResolvedValue({
      id: 'invitation-1',
      delivery: { email: true, whatsapp: false, whatsappErrorCode: 'DISABLED' },
    });

    await expect(service.decide('prospect-1', 'admin-1', 'invite')).resolves.toMatchObject({
      prospect: { status: 'invited', invitationId: 'invitation-1', reviewedBy: 'admin-1' },
      delivery: { email: true, whatsapp: false, whatsappErrorCode: 'DISABLED' },
    });
    expect(invitations.create).toHaveBeenCalledWith({
      name: 'Amina',
      email: 'amina@example.com',
      phone: '+237600000000',
      whatsappOptIn: true,
    }, 'admin-1');
  });

  it('rejects duplicate active applications for an email', async () => {
    groupProposals.findOne.mockResolvedValue({
      id: '4e6a3b44-4664-4e8f-a5cf-bd7a09d198be',
      name: 'Artisans de Yaoundé',
      url: 'https://facebook.com/groups/artisans',
      status: 'request_sent',
    });
    prospects.findOne.mockResolvedValue({ id: 'existing' });

    await expect(service.submit({
      name: 'Amina',
      email: 'amina@example.com',
      trade: 'Tissage',
      region: 'Yaoundé',
      sourceProposalId: '4e6a3b44-4664-4e8f-a5cf-bd7a09d198be',
      emailConsent: true,
    })).rejects.toThrow('déjà en cours');
  });
});
