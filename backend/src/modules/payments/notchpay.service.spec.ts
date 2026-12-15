import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotchPayService } from './notchpay.service.js';

function createConfig(values: Record<string, string>) {
  return { get: vi.fn((key: string) => values[key]) };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('NotchPayService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('initializes a hosted payment with the public key and Cameroon channel', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      code: 201,
      message: 'Payment initialized',
      transaction: {
        reference: 'trx.test_pay-1',
        merchant_reference: 'order-1',
        status: 'pending',
      },
      authorization_url: 'https://pay.notchpay.co/pay-1',
    }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new NotchPayService(createConfig({
      NOTCHPAY_MODE: 'test',
      NOTCHPAY_PUBLIC_KEY: 'pk_test_123',
      NOTCHPAY_WEBHOOK_HASH: 'hsk_test_123',
      FRONTEND_URL: 'https://artisanconnect.africa',
    }) as never);

    await expect(service.initializePayment({
      amount: 10000,
      reference: 'order-1',
      method: 'momo',
      customer: { phone: '+237670000000' },
      description: 'Commande ArtisanConnect',
    })).resolves.toMatchObject({
      reference: 'order-1',
      transactionId: 'trx.test_pay-1',
      status: 'PENDING',
      authorizationUrl: 'https://pay.notchpay.co/pay-1',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.notchpay.co/payments',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'pk_test_123' }),
      }),
    );
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      reference: 'order-1',
      currency: 'XAF',
      locked_channel: 'cm.mtn',
      callback: 'https://artisanconnect.africa/orders?notchpay=1',
    });
  });

  it('retrieves and maps a completed payment', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      code: 202,
      transaction: {
        reference: 'trx.test_pay-1',
        merchant_reference: 'order-1',
        status: 'complete',
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new NotchPayService(createConfig({
      NOTCHPAY_MODE: 'live',
      NOTCHPAY_PUBLIC_KEY: 'pk_live_123',
      NOTCHPAY_WEBHOOK_HASH: 'hsk_live_123',
    }) as never);

    await expect(service.getPaymentStatus('trx.test_pay-1', 'order-1')).resolves.toMatchObject({
      reference: 'order-1',
      transactionId: 'trx.test_pay-1',
      status: 'SUCCESS',
    });
  });

  it('verifies webhook signatures with HMAC SHA-256', () => {
    const service = new NotchPayService(createConfig({
      NOTCHPAY_MODE: 'live',
      NOTCHPAY_PUBLIC_KEY: 'pk_live_123',
      NOTCHPAY_WEBHOOK_HASH: 'hsk_live_123',
    }) as never);
    const rawBody = Buffer.from(JSON.stringify({ type: 'payment.complete' }));
    const signature = createHmac('sha256', 'hsk_live_123').update(rawBody).digest('hex');

    expect(() => service.verifyWebhookSignature({ 'x-notch-signature': signature }, rawBody)).not.toThrow();
    expect(() => service.verifyWebhookSignature({ 'x-notch-signature': 'bad' }, rawBody)).toThrow();
  });
});
