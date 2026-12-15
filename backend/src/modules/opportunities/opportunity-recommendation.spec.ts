import { describe, expect, it } from 'vitest';
import { calculateRecommendation } from './opportunity-recommendation.js';

describe('opportunity recommendation scoring', () => {
  it('scores an exact trade, nearby location and active availability as high confidence', () => {
    const result = calculateRecommendation({
      candidateCategories: ['Menuiserie'],
      opportunityTrades: ['menuiserie'],
      candidateLocations: ['Yaoundé', 'Yaoundé VII'],
      opportunityLocation: 'Yaoundé',
      availability: 'available',
      formalized: true,
      acceptedGroupCount: 1,
    });

    expect(result.score).toBe(80);
    expect(result.confidence).toBe('high');
    expect(result.reasons).toContain('Métier correspondant');
    expect(result.reasons).toContain('Zone géographique proche');
  });

  it('uses complementary skills when the exact trade is absent', () => {
    const result = calculateRecommendation({
      candidateCategories: ['Ameublement'],
      opportunityTrades: ['menuiserie'],
      candidateLocations: ['Douala'],
      opportunityLocation: 'Yaoundé',
      availability: 'busy',
      formalized: true,
      acceptedGroupCount: 0,
    });

    expect(result.score).toBe(35);
    expect(result.confidence).toBe('low');
    expect(result.reasons).toContain('Compétence complémentaire');
  });

  it('returns low confidence for a candidate with no useful match', () => {
    const result = calculateRecommendation({
      candidateCategories: ['Cuisine'],
      opportunityTrades: ['menuiserie'],
      candidateLocations: ['Douala'],
      opportunityLocation: 'Yaoundé',
      availability: 'unavailable',
      formalized: false,
      acceptedGroupCount: 0,
    });

    expect(result.score).toBe(0);
    expect(result.confidence).toBe('low');
    expect(result.reasons).toEqual([]);
  });
});
