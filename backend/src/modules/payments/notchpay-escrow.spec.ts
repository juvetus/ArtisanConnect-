import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EscrowService } from './escrow.service.js';

describe('EscrowService Notch Pay callbacks', () => {
  it('confirms a payment only after rechecking its status with Notch Pay', async () => {
    const payment = {
      orderId: 'order-1',
      status: 'pending',
      notchpayReference: 'order-1',
      notchpayTransactionId: 'pay-1',
      notchpayAuthorizationUrl: 'https://pay.notchpay.co/pay-1',
    };
    const paymentRepository = {
      findOne: vi.fn().mockResolvedValue(payment),
      save: vi.fn(async (entity) => entity),
    };
    const manager = {
      findOne: vi.fn().mockResolvedValue(payment),
      save: vi.fn(async (entity) => entity),
      update: vi.fn(),
    };
    const dataSource = {
      getRepository: vi.fn().mockReturnValue(paymentRepository),
      transaction: vi.fn(async (callback: (transactionManager: typeof manager) => Promise<unknown>) => callback(manager)),
    };
    const notchPayService = {
      getPaymentStatus: vi.fn().mockResolvedValue({
        reference: 'order-1',
        transactionId: 'pay-1',
        status: 'SUCCESS',
      }),
    };
    const invoicesService = { issueForOrder: vi.fn().mockResolvedValue({ id: 'invoice-1' }) };
    const service = new EscrowService(
      {} as never,
      dataSource as never,
      {} as never,
      {} as never,
      notchPayService as never,
      invoicesService as never,
    );

    const result = await service.handleNotchPayWebhook({
      type: 'payment.complete',
      data: { reference: 'order-1' },
    });

    expect(notchPayService.getPaymentStatus).toHaveBeenCalledWith('pay-1', 'order-1');
    expect(payment.status).toBe('confirmed');
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), 'order-1', { status: 'confirmed' });
    expect(invoicesService.issueForOrder).toHaveBeenCalledWith('order-1');
    expect(result).toMatchObject({ success: true, status: 'SUCCESS', paymentStatus: 'confirmed' });
  });

  it('rejects webhook references that are not associated with a transaction', async () => {
    const paymentRepository = {
      findOne: vi.fn().mockResolvedValue(null),
    };
    const notchPayService = { getPaymentStatus: vi.fn() };
    const service = new EscrowService(
      {} as never,
      { getRepository: vi.fn().mockReturnValue(paymentRepository) } as never,
      {} as never,
      {} as never,
      notchPayService as never,
      {} as never,
    );

    await expect(service.handleNotchPayWebhook({
      type: 'payment.complete',
      data: { reference: 'unknown-reference' },
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(notchPayService.getPaymentStatus).not.toHaveBeenCalled();
  });

  it('returns pending status and keeps the hosted checkout URL', async () => {
    const payment = {
      orderId: 'order-card',
      method: 'card',
      status: 'pending',
      notchpayReference: 'notchpay-card',
      notchpayTransactionId: 'pay-card',
      notchpayAuthorizationUrl: 'https://pay.notchpay.co/pay-card',
    };
    const paymentRepository = { findOne: vi.fn().mockResolvedValue(payment) };
    const manager = {
      findOne: vi.fn().mockResolvedValue(payment),
      save: vi.fn(async (entity) => entity),
      update: vi.fn(),
    };
    const dataSource = {
      getRepository: vi.fn().mockReturnValue(paymentRepository),
      transaction: vi.fn(async (callback: (transactionManager: typeof manager) => Promise<unknown>) => callback(manager)),
    };
    const notchPayService = {
      getPaymentStatus: vi.fn().mockResolvedValue({
        reference: 'order-card',
        transactionId: 'pay-card',
        status: 'PENDING',
      }),
    };
    const service = new EscrowService(
      { findOne: vi.fn().mockResolvedValue({
        id: 'order-card',
        buyerId: 'buyer-card',
        sellerId: 'seller-card',
      }) } as never,
      dataSource as never,
      {} as never,
      {} as never,
      notchPayService as never,
      {} as never,
    );

    const status = await service.checkNotchPayStatus('notchpay-card', 'buyer-card');

    expect(paymentRepository.findOne).toHaveBeenCalledWith({
      where: [
        { orderId: 'notchpay-card' },
        { notchpayReference: 'notchpay-card' },
      ],
    });
    expect(status).toMatchObject({
      status: 'PENDING',
      paymentStatus: 'pending',
      authorizationUrl: payment.notchpayAuthorizationUrl,
    });
  });

  it('retries initialization when a stale reference has no Notch Pay transaction', async () => {
    const payment = {
      orderId: 'order-stale',
      status: 'pending',
      notchpayReference: 'order-stale',
      notchpayTransactionId: null,
      notchpayAuthorizationUrl: null,
    };
    const paymentRepository = {
      findOne: vi.fn().mockResolvedValue(payment),
      save: vi.fn(async (entity) => entity),
    };
    const manager = {
      findOne: vi.fn().mockResolvedValue(payment),
      save: vi.fn(async (entity) => entity),
      update: vi.fn(),
    };
    const dataSource = {
      getRepository: vi.fn().mockReturnValue(paymentRepository),
      transaction: vi.fn(async (callback: (transactionManager: typeof manager) => Promise<unknown>) => callback(manager)),
    };
    const notchPayService = {
      getPaymentStatus: vi.fn(),
      initializePayment: vi.fn(async (input: { reference: string }) => ({
        reference: input.reference,
        transactionId: 'pay-stale',
        status: 'PENDING',
        authorizationUrl: 'https://pay.notchpay.co/pay-stale',
      })),
    };
    const service = new EscrowService(
      { findOne: vi.fn().mockResolvedValue({
        id: 'order-stale',
        buyerId: 'buyer-stale',
        sellerId: 'seller-stale',
        paymentMethod: 'orange_money',
        totalPrice: 25000,
        status: 'pending',
      }) } as never,
      dataSource as never,
      {} as never,
      {} as never,
      notchPayService as never,
      {} as never,
    );

    const result = await service.initiateNotchPayPayment(
      'order-stale',
      'buyer-stale',
      'orange_money',
      '237670000000',
    );

    expect(notchPayService.getPaymentStatus).not.toHaveBeenCalled();
    expect(notchPayService.initializePayment).toHaveBeenCalledWith(expect.objectContaining({
      reference: expect.stringMatching(/^order-stale-/),
      method: 'orange_money',
    }));
    expect(result).toMatchObject({
      reference: expect.stringMatching(/^order-stale-/),
      transactionId: 'pay-stale',
      status: 'PENDING',
      authorizationUrl: 'https://pay.notchpay.co/pay-stale',
    });
  });
});
