import { WhatsAppService } from './whatsapp.service.js';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('WhatsAppService', () => {
  const configValues: Record<string, string> = {
    WHATSAPP_ACCESS_TOKEN: 'test-token',
    WHATSAPP_PHONE_NUMBER_ID: 'phone-number-id',
    WHATSAPP_NOTIFICATION_TEMPLATE: 'generic_notification',
    WHATSAPP_SERVICE_REQUEST_TEMPLATE: 'new_service_request',
    WHATSAPP_APP_SECRET: 'app-secret',
  };
  const config = {
    get: vi.fn((key: string, fallback?: string) => configValues[key] ?? fallback),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ messages: [{ id: 'wamid-test' }] }),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('conserve l’indicatif international français du numéro admin de fallback', async () => {
    const service = new WhatsAppService(config as never);

    await service.sendNotification(undefined, 'Administration', 'Aucune correspondance', 'Aucun artisan trouvé.', 'https://artisanconnect.cm/admin', true);

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/phone-number-id/messages'), expect.objectContaining({
      body: expect.stringContaining('"to":"33782510546"'),
    }));
  });

  it('envoie une notification à un numéro international avec le modèle générique configuré', async () => {
    const service = new WhatsAppService(config as never);

    await service.sendNotification('+237699000001', 'Awa', 'Nouvelle commande', 'Une commande vous attend.', 'https://artisanconnect.cm/dashboard');

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/phone-number-id/messages'), expect.objectContaining({
      body: expect.stringContaining('"name":"generic_notification"'),
    }));
  });

  it('retourne l’identifiant Meta et les erreurs détaillées', async () => {
    const service = new WhatsAppService(config as never);
    await expect(service.sendNotificationDetailed('+237699000001', 'Awa', 'Titre', 'Contenu', 'https://example.test')).resolves.toMatchObject({
      success: true,
      messageId: 'wamid-test',
    });

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: vi.fn().mockResolvedValue({
        error: { code: 131026, message: 'Numéro invalide' },
      }),
    } as never);
    await expect(service.sendNotificationDetailed('+237699000001', 'Awa', 'Titre', 'Contenu', 'https://example.test')).resolves.toMatchObject({
      success: false,
      errorCode: '131026',
      errorMessage: 'Numéro invalide',
    });
  });

  it('vérifie la signature HMAC du webhook WhatsApp', () => {
    const service = new WhatsAppService(config as never);
    const rawBody = Buffer.from(JSON.stringify({ entry: [] }));
    const signature = createHmac('sha256', 'app-secret').update(rawBody).digest('hex');

    expect(() => service.verifyWebhookSignature(
      { 'x-hub-signature-256': `sha256=${signature}` },
      rawBody,
    )).not.toThrow();
    expect(() => service.verifyWebhookSignature(
      { 'x-hub-signature-256': 'sha256=bad' },
      rawBody,
    )).toThrow();
  });
});