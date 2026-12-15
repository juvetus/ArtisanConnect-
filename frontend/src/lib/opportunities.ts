import { categoryLabel } from './categories';
import type { Language } from './i18n';

export interface Opportunity {
  id: string;
  source: 'armp' | 'ungm' | 'sangobids' | 'manual';
  sourceUrl: string;
  title: string;
  organization: string;
  location: string;
  reference: string;
  deadline: string | null;
  summary: string;
  trades: string[];
  status: 'draft' | 'published' | 'archived';
  analysisStatus: 'pending' | 'done' | 'failed';
  analysisError: string | null;
  closed?: boolean;
}

export interface OpportunityPreferences {
  subscribed: boolean;
  trades: string[];
  emailEnabled: boolean;
  whatsappEnabled: boolean;
}

export interface OpportunityGroup {
  id: string;
  name: string;
  description: string;
  capacity: number;
  status: 'open' | 'closed';
  ownerId: string;
  ownerName: string;
  members: { id: string; userId: string; name: string; status: 'pending' | 'accepted' | 'rejected' }[];
}

export interface OpportunityRecommendation {
  id: string;
  artisanId: string;
  name: string;
  location: string | null;
  categories: string[];
  score: number;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
  status: 'suggested' | 'invited' | 'accepted' | 'rejected';
}

export interface OpportunityConfig {
  trades: string[];
  scheduled: boolean;
  emailAvailable: boolean;
  whatsappAvailable: boolean;
  sources: {
    key: string; name: string; url: string | null; automatic: boolean;
    group: 'public' | 'aggregator' | 'un' | 'council' | 'company';
    status: 'automatic' | 'manual' | 'blocked' | 'covered' | 'planned';
    note: string; noteEn: string;
  }[];
}

export interface OpportunityDashboard extends OpportunityConfig {
  drafts: number;
  published: number;
  lastCollectionStatus: string | null;
  lastSuccessfulAt: string | null;
  runs: {
    id: string;
    source: string;
    status: string;
    fetched: number;
    imported: number;
    duplicateCount: number;
    expiredCount: number;
    error: string | null;
    createdAt: string;
    finishedAt: string | null;
  }[];
  deliveries: {
    counts: { status: string; count: number }[];
    items: {
      id: string;
      opportunityId: string;
      channel: string;
      status: string;
      error: string | null;
      providerMessageId: string | null;
      providerStatus: 'sent' | 'delivered' | 'read' | 'failed' | null;
      providerErrorCode: string | null;
      createdAt: string;
    }[];
  };
}

export function opportunityTradeLabel(trade: string, language: Language) {
  if (trade === 'peinture') return language === 'en' ? 'Painting' : 'Peinture';
  if (trade === 'numerique') return language === 'en' ? 'Digital services' : 'Numérique';
  return categoryLabel(trade, language);
}

export function sortOpportunityTrades(trades: string[], language: Language): string[] {
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  return [...trades].sort((a, b) => collator.compare(opportunityTradeLabel(a, language), opportunityTradeLabel(b, language)));
}

export function opportunityDate(value: string | null, language: Language) {
  return value ? new Date(value).toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR', { timeZone: 'Africa/Douala' }) : (language === 'en' ? 'To be checked' : 'À vérifier');
}
