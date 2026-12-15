import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OpportunitiesService } from './opportunities.service.js';

describe('opportunity artisan access', () => {
  it('allows every active artisan account without formalization', async () => {
    const findOneBy = vi.fn().mockResolvedValue({
      id: 'artisan-1',
      role: 'artisan',
      isActive: true,
      hasRccm: null,
      hasNiu: null,
      hasProfessionalArtisanCard: null,
    });
    const service = new OpportunitiesService(
      {} as never,
      {} as never,
      { manager: { findOneBy } } as never,
      {} as never,
    );

    await expect(service.assertEligible('artisan-1')).resolves.toMatchObject({
      id: 'artisan-1',
      role: 'artisan',
    });
  });

  it('rejects inactive artisan accounts', async () => {
    const findOneBy = vi.fn().mockResolvedValue({
      id: 'artisan-1',
      role: 'artisan',
      isActive: false,
    });
    const service = new OpportunitiesService(
      {} as never,
      {} as never,
      { manager: { findOneBy } } as never,
      {} as never,
    );

    await expect(service.assertEligible('artisan-1')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
