import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { CompanyInterestRateLimitGuard } from './company-interest-rate-limit.guard.js';

describe('CompanyInterestRateLimitGuard', () => {
  it('fails closed without a configured secret or a client address', async () => {
    const db = { query: vi.fn() };
    const context = (ip: string | undefined) => ({ switchToHttp: () => ({ getRequest: () => ({ ip }) }) });
    const unconfigured = new CompanyInterestRateLimitGuard(db as never, new ConfigService());
    await expect(unconfigured.canActivate(context('127.0.0.1') as never)).rejects.toThrow('Protection du formulaire indisponible');
    const configured = new CompanyInterestRateLimitGuard(db as never, new ConfigService({ COMPANY_INTEREST_RATE_LIMIT_SECRET: 'test-secret-with-at-least-32-characters' }));
    await expect(configured.canActivate(context(undefined) as never)).rejects.toThrow('Protection du formulaire indisponible');
    expect(db.query).not.toHaveBeenCalled();
  });
});
