import { describe, expect, it } from 'vitest';
import { buildOpportunityFingerprint, shouldAlertRepeatedFailure } from './opportunity-dedup.js';

describe('opportunity collection deduplication', () => {
  it('uses reference, organization and deadline for cross-source notices', () => {
    const first = {
      source: 'armp' as const,
      externalId: 'armp-1',
      sourceUrl: 'https://armp.cm/details?id=1',
      title: 'Construction d’un atelier',
      organization: 'Commune de Yaoundé',
      location: 'Centre',
      reference: 'AO-123',
      deadline: new Date('2030-11-15T09:30:00Z'),
    };
    const second = {
      ...first,
      source: 'ungm' as const,
      externalId: 'ungm-1',
      sourceUrl: 'https://www.ungm.org/Public/Notice/123',
      title: 'Titre différent mais même référence',
    };

    expect(buildOpportunityFingerprint(first)).toBe(buildOpportunityFingerprint(second));
  });

  it('uses normalized title, organization, deadline and URL without a reference', () => {
    const notice = {
      source: 'sangobids' as const,
      externalId: 'id-1',
      sourceUrl: 'https://sangobids.com/tenders/id-1/appel-offres',
      title: 'Appel d’offres — Mobilier',
      organization: 'Commune de Yaoundé',
      location: 'Cameroun',
      reference: '',
      deadline: null,
    };
    expect(buildOpportunityFingerprint(notice)).toBe(
      buildOpportunityFingerprint({
        ...notice,
        sourceUrl: 'https://www.sangobids.com/tenders/id-1/appel-offres/#details',
        title: 'appel d offres mobilier',
        organization: 'COMMUNE DE YAOUNDE',
      }),
    );
  });

  it('alerts only on the third consecutive failure', () => {
    expect(shouldAlertRepeatedFailure([
      { status: 'failed' },
      { status: 'failed' },
      { status: 'failed' },
    ])).toBe(true);
    expect(shouldAlertRepeatedFailure([
      { status: 'failed' },
      { status: 'failed' },
      { status: 'failed' },
      { status: 'failed' },
    ])).toBe(false);
    expect(shouldAlertRepeatedFailure([
      { status: 'failed' },
      { status: 'failed' },
      { status: 'completed' },
    ])).toBe(false);
  });
});
