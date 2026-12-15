export type RecommendationConfidence = 'high' | 'medium' | 'low';

export interface RecommendationInput {
  candidateCategories: string[];
  opportunityTrades: string[];
  candidateLocations: string[];
  opportunityLocation: string;
  availability: 'available' | 'busy' | 'unavailable' | null;
  formalized: boolean;
  acceptedGroupCount: number;
}

export interface RecommendationResult {
  score: number;
  confidence: RecommendationConfidence;
  reasons: string[];
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const RELATED_TRADES: Record<string, string[]> = {
  menuiserie: ['ameublement', 'bois_sculpte', 'aluminium_vitrerie'],
  maconnerie: ['renovation', 'plomberie', 'electricite', 'aluminium_vitrerie'],
  plomberie: ['maconnerie', 'renovation', 'electricite'],
  electricite: ['solaire', 'infrastructure', 'support_it', 'videosurveillance'],
  couture: ['mode', 'textile_traditionnel', 'tissage'],
  tissage: ['couture', 'textile_traditionnel', 'mode'],
  peinture: ['art_mural', 'renovation', 'decoration'],
  evenementiel: ['traiteur', 'sonorisation', 'photographie', 'maquillage'],
  numerique: ['developpement', 'marketing_digital', 'graphisme', 'support_it'],
};

function categoryMatches(candidate: string, trade: string): boolean {
  const normalizedCandidate = normalize(candidate);
  const normalizedTrade = normalize(trade);
  return normalizedCandidate === normalizedTrade
    || normalizedCandidate.includes(normalizedTrade)
    || normalizedTrade.includes(normalizedCandidate);
}

export function calculateRecommendation(input: RecommendationInput): RecommendationResult {
  const candidateCategories = input.candidateCategories.map(normalize);
  const opportunityTrades = input.opportunityTrades.map(normalize);
  const exactTrade = candidateCategories.some((candidate) =>
    opportunityTrades.some((trade) => categoryMatches(candidate, trade)));
  const complementary = candidateCategories.some((candidate) =>
    opportunityTrades.some((trade) =>
      RELATED_TRADES[trade]?.some((related) => categoryMatches(candidate, related))));
  const location = normalize(input.opportunityLocation);
  const candidateLocations = input.candidateLocations.map(normalize);
  const locationMatch = location !== 'cameroun'
    && candidateLocations.some((candidate) =>
      candidate && (candidate.includes(location) || location.includes(candidate)));
  const availabilityScore = input.availability === 'available'
    ? 10
    : input.availability === 'busy'
      ? 5
      : input.availability === 'unavailable'
        ? 0
        : 5;

  const score = (exactTrade ? 40 : 0)
    + (complementary ? 20 : 0)
    + (locationMatch ? 15 : 0)
    + availabilityScore
    + (input.formalized ? 10 : 0)
    + (input.acceptedGroupCount > 0 ? 5 : 0);

  const reasons: string[] = [];
  if (exactTrade) reasons.push('Métier correspondant');
  if (complementary) reasons.push('Compétence complémentaire');
  if (locationMatch) reasons.push('Zone géographique proche');
  if (input.availability === 'available') reasons.push('Disponibilité active');
  if (input.formalized) reasons.push('Profil formalisé');
  if (input.acceptedGroupCount > 0) reasons.push('Expérience de groupement');

  const confidence: RecommendationConfidence = score >= 75
    ? 'high'
    : score >= 50
      ? 'medium'
      : 'low';

  return { score, confidence, reasons };
}
