import { describe, expect, it, vi } from 'vitest';
import { OpportunityAlertsService } from './opportunity-alerts.service.js';

describe('OpportunityAlertsService WhatsApp webhook', () => {
  it('updates provider delivery status from a signed Meta webhook', async () => {
    const update = vi.fn().mockResolvedValue({ affected: 1 });
    const repo = { update };
    const db = {
      getRepository: vi.fn().mockReturnValue(repo),
    };
    const whatsapp = {
      verifyWebhookSignature: vi.fn(),
    };
    const service = new OpportunityAlertsService(
      db as never,
      {} as never,
      {} as never,
      {} as never,
      whatsapp as never,
    );

    await expect(service.handleWhatsAppWebhook({
      entry: [{
        changes: [{
          value: {
            statuses: [{
              id: 'wamid-test',
              status: 'delivered',
            }],
          },
        }],
      }],
    }, { 'x-hub-signature-256': 'sha256=test' }, Buffer.from('{}'))).resolves.toEqual({
      success: true,
      updated: 1,
    });

    expect(whatsapp.verifyWebhookSignature).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(
      { providerMessageId: 'wamid-test' },
      {
        providerStatus: 'delivered',
        providerErrorCode: null,
        error: null,
        status: 'sent',
      },
    );
  });

  it('marks a failed provider status with the Meta error code', async () => {
    const update = vi.fn().mockResolvedValue({ affected: 1 });
    const db = {
      getRepository: vi.fn().mockReturnValue({ update }),
    };
    const service = new OpportunityAlertsService(
      db as never,
      {} as never,
      {} as never,
      {} as never,
      { verifyWebhookSignature: vi.fn() } as never,
    );

    await service.handleWhatsAppWebhook({
      entry: [{
        changes: [{
          value: {
            statuses: [{
              id: 'wamid-failed',
              status: 'failed',
              errors: [{ code: 131026, title: 'Numéro invalide' }],
            }],
          },
        }],
      }],
    }, {}, Buffer.from('{}'));

    expect(update).toHaveBeenCalledWith(
      { providerMessageId: 'wamid-failed' },
      {
        providerStatus: 'failed',
        providerErrorCode: '131026',
        error: 'Numéro invalide',
        status: 'failed',
      },
    );
  });
});
