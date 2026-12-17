import { categoryLabel } from './categories';
import type { Language } from './i18n';

export interface Opportunity {
  restricted?: false;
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

export interface RestrictedOpportunity {
  id: string;
  restricted: true;
}

export interface CompanyProspect {
  id: string;
  name: string;
  sourceUrl: string;
  sourceObservedOn: string | null;
  activity: string;
  location: string;
  trades: string[];
  status: 'pending' | 'verified' | 'rejected';
  revision: number;
  createdAt: string;
  ccimaRecordId: number | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactReviewAt: string | null;
  contactClearedAt: string | null;
}

export type CompanyProspectDetails = Pick<CompanyProspect, 'name' | 'sourceUrl' | 'sourceObservedOn' | 'activity' | 'location' | 'trades'>;
type CompanyProspectSnapshot = Omit<CompanyProspectDetails, 'sourceObservedOn'> & { sourceObservedOn?: string | null };

export interface CompanyProspectRevision {
  id: string;
  revision: number;
  previousValues: CompanyProspectSnapshot;
  updatedValues: CompanyProspectSnapshot;
  createdById: string;
  createdAt: string;
}

export interface CompanyProspectDuplicate {
  id: string;
  name: string;
  sourceUrl: string;
  location: string;
  status: CompanyProspect['status'];
  reasons: ('name' | 'current_source' | 'previous_source')[];
}

export type CompanyFollowUpEventType = 'connection' | 'application' | 'result' | 'note';
export type CompanyDeclarationType = Exclude<CompanyFollowUpEventType, 'note'>;

export interface CompanyFollowUp {
  id: string;
  prospectId: string;
  opportunityId: string;
  createdById: string;
  createdAt: string;
  notice: { id: string; title: string; status: string; deadline: string | null };
  events: { id: string; type: CompanyFollowUpEventType; details: string; origin: 'internal' | 'company'; createdById: string; createdAt: string }[];
}

export interface CompanyAgreement {
  id: string;
  prospectId: string;
  agreementReference: string;
  termsVersion: string;
  signedOn: string;
  commissionBasisPoints: number;
  verifiedById: string;
  verifiedAt: string;
  revokedAt: string | null;
  revokedById: string | null;
  revocationReason: string | null;
}

export interface CompanyAccountLink {
  id: string;
  prospectId: string;
  userId: string;
  evidenceReference: string;
  verifiedById: string;
  verifiedAt: string;
  revokedAt: string | null;
  revokedById: string | null;
  revocationReason: string | null;
  account: { id: string; name: string | null; email: string; role: string; isActive: boolean };
}

export interface MyCompany {
  prospectId: string;
  companyName: string;
  linkedAt: string;
  hasActiveAgreement: boolean;
}

export interface MyFollowedOpportunity {
  prospectId: string;
  companyName: string;
  opportunityId: string;
  title: string;
  expired: boolean;
  declarations: { id: string; type: CompanyDeclarationType; details: string; createdById: string; createdAt: string }[];
}

export interface MyOpportunityContract {
  id: string;
  reference: string;
  amountExcludingTax: string;
  currency: string;
  status: 'pending' | 'validated' | 'rejected';
  invalidatedAt: string | null;
  companyConfirmedAt: string | null;
  artisanConfirmedAt: string | null;
  companyName: string;
  noticeTitle: string;
  groupName: string | null;
  artisanName: string | null;
}

export interface OpportunityContract extends Omit<MyOpportunityContract, 'companyName'> {
  followUpId: string;
  agreementId: string;
  artisanId: string;
  groupId: string | null;
  createdById: string;
  createdAt: string;
  companyConfirmedById: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  invalidatedById: string | null;
  invalidationReason: string | null;
  replacesContractId: string | null;
  replacedById: string | null;
}

export interface OpportunityCommissionAllocation {
  party: 'company' | 'artisan' | 'platform' | 'other';
  recipientId: string | null;
  amount: string;
}

export interface OpportunityCommission {
  id: string;
  contractId: string;
  currency: string;
  contractAmountExcludingTax: string;
  basisPoints: number;
  totalAmount: string;
  allocations: OpportunityCommissionAllocation[];
  status: 'calculated' | 'validated' | 'paid' | 'cancelled' | 'disputed';
  paidAmount: string;
  paymentReference: string | null;
  paidAt: string | null;
  calculatedById: string;
  calculatedAt: string;
  validatedById: string | null;
  validatedAt: string | null;
  correctedById: string | null;
  correctedAt: string | null;
  correctionReason: string | null;
  disputeReason: string | null;
  updatedAt: string;
}

export interface OpportunityContractDuplicate {
  id: string;
  reference: string;
  status: OpportunityContract['status'];
  invalidatedAt: string | null;
  replacedById: string | null;
  createdAt: string;
  noticeTitle: string;
  agreementReference: string;
  artisanName: string | null;
  groupName: string | null;
}

export interface OpportunityDisclosure {
  id: string;
  agreementId: string;
  opportunityId: string;
  recipientId: string;
  createdById: string;
  createdAt: string;
  revokedAt: string | null;
  revokedById: string | null;
  revocationReason: string | null;
  recipient: { id: string; name: string | null; email: string; role: string };
  notice: { id: string; title: string };
}

export interface CompanyOpportunityMatch {
  notice: Opportunity;
  trades: string[];
  sameLocation: boolean;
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
  disclosureEnforced: boolean;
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
