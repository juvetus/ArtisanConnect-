import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ArtisanInvitationsService } from './artisan-invitations.service.js';

function createService(options: { whatsappEnabled?: boolean; emailSent?: boolean } = {}) {
  const savedInvitations: Array<Record<string, unknown>> = [];
  const invitations = {
    create: vi.fn((data) => data),
    findOne: vi.fn().mockResolvedValue(null),
    save: vi.fn(async (invitation) => {
      const saved = { ...invitation, id: invitation.id ?? 'invitation-1' };
      savedInvitations.push(saved);
      return saved;
    }),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  const users = { findByEmail: vi.fn().mockResolvedValue(null) };
  const email = { sendArtisanInvitation: vi.fn().mockResolvedValue(options.emailSent ?? true) };
  const whatsapp = { sendNotificationDetailed: vi.fn().mockResolvedValue({ success: true, messageId: 'message-1' }) };
  const config = {
    get: vi.fn((key: string, defaultValue?: string) => {
      if (key === 'FRONTEND_URL') return 'https://artisanconnect.example';
      if (key === 'ARTISAN_INVITATION_WHATSAPP_ENABLED') return options.whatsappEnabled ? 'true' : 'false';
      return defaultValue;
    }),
  };
  const service = new ArtisanInvitationsService(
    invitations as never,
    users as never,
    email as never,
    whatsapp as never,
    config as never,
  );
  return { service, invitations, users, email, whatsapp, savedInvitations };
}

describe('ArtisanInvitationsService', () => {
  it('sends email, stores only a token hash, and does not contact WhatsApp without consent', async () => {
    const { service, invitations, email, whatsapp, savedInvitations } = createService();

    const result = await service.create({
      name: 'Awa',
      email: ' Awa@Example.com ',
    }, 'admin-1');

    expect(result).toMatchObject({
      id: 'invitation-1',
      email: 'awa@example.com',
      delivery: { email: true, whatsapp: null },
    });
    expect(email.sendArtisanInvitation).toHaveBeenCalledWith(expect.objectContaining({
      to: 'awa@example.com',
      artisanName: 'Awa',
      invitationUrl: expect.stringContaining('/register?role=artisan&invitation='),
    }));
    const invitationUrl = String(email.sendArtisanInvitation.mock.calls[0][0].invitationUrl);
    const token = new URL(invitationUrl).searchParams.get('invitation');
    expect(token).toMatch(/^[a-f\d]{64}$/);
    expect(savedInvitations[0].tokenHash).toBe(createHash('sha256').update(token!).digest('hex'));
    expect(savedInvitations[0]).not.toHaveProperty('token');
    expect(savedInvitations[1].status).toBe('sent');
    expect(whatsapp.sendNotificationDetailed).not.toHaveBeenCalled();
    expect(invitations.save).toHaveBeenCalledTimes(2);
  });

  it('sends WhatsApp only when explicit opt-in and the channel flag are both enabled', async () => {
    const { service, whatsapp, savedInvitations } = createService({ whatsappEnabled: true });

    const result = await service.create({
      name: 'Awa',
      email: 'awa@example.com',
      phone: '+237699000000',
      whatsappOptIn: true,
    }, 'admin-1');

    expect(result.delivery).toEqual({ email: true, whatsapp: true });
    expect(whatsapp.sendNotificationDetailed).toHaveBeenCalledWith(
      '+237699000000',
      'Awa',
      'Invitation ArtisanConnect',
      expect.any(String),
      expect.stringContaining('invitation='),
    );
    expect(savedInvitations[0].whatsappOptInAt).toBeInstanceOf(Date);
    expect(savedInvitations[2].whatsappSentAt).toBeInstanceOf(Date);
  });

  it('keeps WhatsApp disabled by default even when the candidate opted in', async () => {
    const { service, whatsapp } = createService();

    const result = await service.create({
      name: 'Awa',
      email: 'awa@example.com',
      phone: '+237699000000',
      whatsappOptIn: true,
    }, 'admin-1');

    expect(result.delivery).toEqual({ email: true, whatsapp: false, whatsappErrorCode: 'DISABLED' });
    expect(whatsapp.sendNotificationDetailed).not.toHaveBeenCalled();
  });

  it('rejects WhatsApp opt-in without a phone number', async () => {
    const { service, invitations } = createService();

    await expect(service.create({
      name: 'Awa',
      email: 'awa@example.com',
      whatsappOptIn: true,
    }, 'admin-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(invitations.save).not.toHaveBeenCalled();
  });

  it('reports email delivery failure and does not send an invitation link over WhatsApp', async () => {
    const { service, invitations, whatsapp, savedInvitations } = createService({ emailSent: false, whatsappEnabled: true });

    await expect(service.create({
      name: 'Awa',
      email: 'awa@example.com',
      phone: '+237699000000',
      whatsappOptIn: true,
    }, 'admin-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(savedInvitations[1].status).toBe('failed');
    expect(whatsapp.sendNotificationDetailed).not.toHaveBeenCalled();
  });

  it('rejects duplicate active invitations and existing accounts', async () => {
    const { service, invitations, users } = createService();
    invitations.findOne.mockResolvedValueOnce({ status: 'sent', expiresAt: new Date(Date.now() + 60_000) });

    await expect(service.create({ name: 'Awa', email: 'awa@example.com' }, 'admin-1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(invitations.save).not.toHaveBeenCalled();

    invitations.findOne.mockResolvedValue(null);
    users.findByEmail.mockResolvedValue({ id: 'artisan-1' });
    await expect(service.create({ name: 'Awa', email: 'awa@example.com' }, 'admin-1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(invitations.save).not.toHaveBeenCalled();
  });

  it('validates the invitation email and rejects expired tokens', async () => {
    const { service, invitations } = createService();
    const token = 'a'.repeat(64);
    invitations.findOne.mockResolvedValue({
      id: 'invitation-1',
      name: 'Awa',
      email: 'awa@example.com',
      status: 'sent',
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(service.preview(token)).resolves.toMatchObject({ name: 'Awa', email: 'awa@example.com' });
    await expect(service.validateForRegistration(token, 'other@example.com')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.validateForRegistration(token, 'awa@example.com')).resolves.toBe('invitation-1');

    invitations.findOne.mockResolvedValue({
      id: 'invitation-expired',
      status: 'sent',
      expiresAt: new Date(Date.now() - 1),
    });
    await expect(service.preview(token)).rejects.toBeInstanceOf(BadRequestException);
    expect(invitations.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'expired' }));
  });

  it('marks registration and email acceptance on the invitation record', async () => {
    const { service, invitations } = createService();

    await service.markRegistered('invitation-1', 'artisan-1');
    await service.markAcceptedByUser('artisan-1');

    expect(invitations.update).toHaveBeenNthCalledWith(1, expect.objectContaining({ id: 'invitation-1' }), expect.objectContaining({
      status: 'registered',
      registeredUserId: 'artisan-1',
      registeredAt: expect.any(Date),
    }));
    expect(invitations.update).toHaveBeenNthCalledWith(2, { registeredUserId: 'artisan-1', status: 'registered' }, {
      status: 'accepted',
      acceptedAt: expect.any(Date),
    });
  });
});
