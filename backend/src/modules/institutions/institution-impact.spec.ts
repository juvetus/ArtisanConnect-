import { describe, expect, it } from 'vitest';
import { institutionPeriodBuckets, parseInstitutionPeriod } from './institution-impact.js';

describe('institution impact periods', () => {
  it('returns twelve monthly buckets', () => {
    const buckets = institutionPeriodBuckets('month');
    expect(buckets).toHaveLength(12);
    expect(buckets[0].start.getDate()).toBe(1);
    expect(buckets.at(-1)!.end.getTime()).toBeGreaterThan(buckets.at(-1)!.start.getTime());
  });

  it('returns eight quarterly buckets and five yearly buckets', () => {
    expect(institutionPeriodBuckets('quarter')).toHaveLength(8);
    expect(institutionPeriodBuckets('year')).toHaveLength(5);
  });

  it('accepts only supported period values', () => {
    expect(parseInstitutionPeriod()).toBe('month');
    expect(parseInstitutionPeriod('quarter')).toBe('quarter');
    expect(parseInstitutionPeriod('year')).toBe('year');
    expect(() => parseInstitutionPeriod('week')).toThrow('Période invalide');
  });
});
