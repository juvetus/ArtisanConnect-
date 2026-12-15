export const DEFAULT_PLATFORM_COMMISSION_RATE = 0.18;

export interface CommissionBreakdown {
  platformFee: number;
  partnerCommission: number;
}

export function getPlatformCommissionRate(): number {
  const configuredPercent = process.env.PLATFORM_COMMISSION_PERCENT?.trim();
  const percent = configuredPercent ? Number(configuredPercent) : DEFAULT_PLATFORM_COMMISSION_RATE * 100;
  if (!Number.isFinite(percent) || percent < 10 || percent > 20) {
    throw new Error('PLATFORM_COMMISSION_PERCENT doit être compris entre 10 et 20.');
  }
  return percent / 100;
}

function hasConfiguredSecret(value: string | undefined): boolean {
  return Boolean(value?.trim() && value.trim() !== '...' && !value.toLowerCase().includes('your_'));
}

export function isLivePlatformPayment(method: string): boolean {
  if (process.env.NOTCHPAY_MODE === 'live'
    && hasConfiguredSecret(process.env.NOTCHPAY_PUBLIC_KEY)
    && ['momo', 'orange_money', 'card'].includes(method)) {
    return true;
  }

  if (method === 'momo') {
    return process.env.MOMO_TARGET_ENVIRONMENT?.toLowerCase() === 'production'
      && process.env.MOMO_MODE === 'live'
      && hasConfiguredSecret(process.env.MOMO_API_USER)
      && hasConfiguredSecret(process.env.MOMO_API_KEY)
      && hasConfiguredSecret(process.env.MOMO_SUBSCRIPTION_KEY);
  }

  if (method === 'orange_money') {
    return process.env.ORANGE_MONEY_MODE === 'live'
      && hasConfiguredSecret(process.env.ORANGE_MONEY_CLIENT_ID)
      && hasConfiguredSecret(process.env.ORANGE_MONEY_CLIENT_SECRET)
      && hasConfiguredSecret(process.env.ORANGE_MONEY_MERCHANT_KEY);
  }

  return false;
}

export function calculateCollectedPlatformCommission(
  amount: number,
  method: string,
  commissionRate = getPlatformCommissionRate(),
): number {
  if (!isLivePlatformPayment(method) || !Number.isFinite(amount) || amount <= 0) return 0;
  if (!Number.isFinite(commissionRate) || commissionRate < 0.1 || commissionRate > 0.2) {
    throw new Error('Le taux de commission ArtisanConnect doit être compris entre 10 % et 20 %.');
  }
  return Math.round(amount * commissionRate);
}

export function calculateCollectedCommissionBreakdown(
  amount: number,
  method: string,
  partnerCommissionRate: number | null | undefined,
  commissionRate = getPlatformCommissionRate(),
): CommissionBreakdown {
  const platformFee = calculateCollectedPlatformCommission(amount, method, commissionRate);
  const partnerCommission = partnerCommissionRate !== null && partnerCommissionRate !== undefined
    && Number.isFinite(partnerCommissionRate) && partnerCommissionRate >= 0 && partnerCommissionRate <= 1
    && platformFee > 0
    ? Math.min(Math.round(amount * partnerCommissionRate), platformFee)
    : 0;
  return { platformFee, partnerCommission };
}