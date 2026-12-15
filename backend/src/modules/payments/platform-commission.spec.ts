import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calculateCollectedCommissionBreakdown,
  calculateCollectedPlatformCommission,
  getPlatformCommissionRate,
} from './platform-commission.js';

describe('calculateCollectedPlatformCommission', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('does not charge direct cash payments', () => {
    vi.stubEnv('ORANGE_MONEY_MODE', 'live');
    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', 'client-id');
    vi.stubEnv('ORANGE_MONEY_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('ORANGE_MONEY_MERCHANT_KEY', 'merchant-key');

    expect(calculateCollectedPlatformCommission(10000, 'cash')).toBe(0);
  });

  it('does not count simulated or sandbox payments as collected', () => {
    vi.stubEnv('MOMO_MODE', 'sandbox');
    vi.stubEnv('MOMO_TARGET_ENVIRONMENT', 'sandbox');
    vi.stubEnv('MOMO_API_USER', 'api-user');
    vi.stubEnv('MOMO_API_KEY', 'api-key');
    vi.stubEnv('MOMO_SUBSCRIPTION_KEY', 'subscription-key');
    vi.stubEnv('ORANGE_MONEY_MODE', 'mock');
    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', 'client-id');
    vi.stubEnv('ORANGE_MONEY_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('ORANGE_MONEY_MERCHANT_KEY', 'merchant-key');

    expect(calculateCollectedPlatformCommission(10000, 'momo')).toBe(0);
    expect(calculateCollectedPlatformCommission(10000, 'orange_money')).toBe(0);
  });

  it('calculates the default fifteen percent only for live configured platform payments', () => {
    vi.stubEnv('MOMO_MODE', 'live');
    vi.stubEnv('MOMO_TARGET_ENVIRONMENT', 'production');
    vi.stubEnv('MOMO_API_USER', 'api-user');
    vi.stubEnv('MOMO_API_KEY', 'api-key');
    vi.stubEnv('MOMO_SUBSCRIPTION_KEY', 'subscription-key');

    expect(calculateCollectedPlatformCommission(10001, 'momo')).toBe(1800);
    expect(calculateCollectedPlatformCommission(10000, 'cash')).toBe(0);
  });

  it('counts live Notch Pay payments as collected platform payments', () => {
    vi.stubEnv('NOTCHPAY_MODE', 'live');
    vi.stubEnv('NOTCHPAY_PUBLIC_KEY', 'pk_live_test');

    expect(calculateCollectedPlatformCommission(10000, 'momo')).toBe(1800);
    expect(calculateCollectedPlatformCommission(10000, 'orange_money')).toBe(1800);
    expect(calculateCollectedPlatformCommission(10000, 'card')).toBe(1800);
  });

  it('splits the platform commission with exactly one referred partner', () => {
    vi.stubEnv('ORANGE_MONEY_MODE', 'live');
    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', 'client-id');
    vi.stubEnv('ORANGE_MONEY_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('ORANGE_MONEY_MERCHANT_KEY', 'merchant-key');

    expect(calculateCollectedCommissionBreakdown(100000, 'orange_money', 0.01)).toEqual({
      platformFee: 18000,
      partnerCommission: 1000,
    });
    expect(calculateCollectedCommissionBreakdown(100000, 'orange_money', null)).toEqual({
      platformFee: 18000,
      partnerCommission: 0,
    });
  });

  it('uses the configured rate and rejects values outside the agreed range', () => {
    vi.stubEnv('PLATFORM_COMMISSION_PERCENT', '10');
    expect(getPlatformCommissionRate()).toBe(0.1);
    vi.stubEnv('PLATFORM_COMMISSION_PERCENT', '9');
    expect(() => getPlatformCommissionRate()).toThrow('PLATFORM_COMMISSION_PERCENT doit être compris entre 10 et 20.');
  });

  it('calculates Orange Money commissions only with real credentials and live mode', () => {
    vi.stubEnv('ORANGE_MONEY_MODE', 'live');
    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', 'client-id');
    vi.stubEnv('ORANGE_MONEY_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('ORANGE_MONEY_MERCHANT_KEY', 'merchant-key');

    expect(calculateCollectedPlatformCommission(10000, 'orange_money')).toBe(1800);

    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', '...');
    expect(calculateCollectedPlatformCommission(10000, 'orange_money')).toBe(0);
  });

  it('returns zero for invalid or non-positive amounts', () => {
    vi.stubEnv('ORANGE_MONEY_MODE', 'live');
    vi.stubEnv('ORANGE_MONEY_CLIENT_ID', 'client-id');
    vi.stubEnv('ORANGE_MONEY_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('ORANGE_MONEY_MERCHANT_KEY', 'merchant-key');

    expect(calculateCollectedPlatformCommission(Number.NaN, 'orange_money')).toBe(0);
    expect(calculateCollectedPlatformCommission(0, 'orange_money')).toBe(0);
  });
});