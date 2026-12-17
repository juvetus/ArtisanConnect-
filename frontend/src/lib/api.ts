import type { AdminOverview, AdminSubscription, AnalyticsFunnel, ArtisanFormalization, AuthSession, CustomerRequestStatus, InstitutionDashboard, InstitutionImpact, InstitutionComparison, InstitutionalProgram, InstitutionalResource, Listing, ListingOffer, Message, NotificationsResponse, Order, Paginated, PartnershipRequest, Payment, ProgramApplication, ProgramApplicationStatus, ProgramType, PublicArtisan, Report, ReportReason, ReportStatus, ReportTargetType, ResourceType, Review, Role, Service, ServiceReview, Shop, ShopType, Thread, User } from './types';
import type { CompanyAccountLink, CompanyAgreement, CompanyDeclarationType, CompanyFollowUp, CompanyFollowUpEventType, CompanyOpportunityMatch, CompanyProspect, CompanyProspectDetails, CompanyProspectDuplicate, CompanyProspectRevision, MyCompany, MyFollowedOpportunity, MyOpportunityContract, Opportunity, OpportunityCommission, OpportunityConfig, OpportunityContract, OpportunityContractDuplicate, OpportunityDashboard, OpportunityDisclosure, OpportunityGroup, OpportunityPreferences, OpportunityRecommendation, RestrictedOpportunity } from './opportunities';
import type { InstitutionArtisan, InstitutionGeography } from './types';
import type { TrainingVideo, TrainingVideoInput } from './types';

function institutionQuery(filters: InstitutionGeography): string {
  const query = new URLSearchParams();
  for (const key of ['city', 'district', 'neighborhood'] as const) {
    if (filters[key]) query.set(key, filters[key]);
  }
  return query.size ? `?${query}` : '';
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Permet au contexte d'auth de purger une session dont le jeton n'est plus accepté. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export async function downloadProtectedFile(path: string, filename: string) {
  const response = await fetch(`${API_URL}${path}`, { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const message = Array.isArray(detail?.message) ? detail.message[0] : detail?.message;
    throw new ApiError(message ?? `Erreur de téléchargement (${response.status})`, response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...((options.headers as Record<string, string>) ?? {}),
  };
  // Pour un FormData on laisse le navigateur définir le Content-Type (boundary).
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    // Le backend renvoie { message } sur les erreurs Nest ; sinon on retombe sur le statut.
    const detail = await res.json().catch(() => null);
    const message = Array.isArray(detail?.message) ? detail.message[0] : detail?.message;
    throw new ApiError(message ?? `Erreur ${res.status}`, res.status);
  }

  return res.status === 204 ? (undefined as T) : res.json();
}

const post = <T>(path: string, body: unknown = {}) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

const delete_ = <T>(path: string) =>
  request<T>(path, { method: 'DELETE' });

export const api = {
  trainingVideos: () => request<TrainingVideo[]>('/training-videos'),
  adminTrainingVideos: () => request<TrainingVideo[]>('/training-videos/admin'),
  createTrainingVideo: (data: TrainingVideoInput) => post<TrainingVideo>('/training-videos/admin', data),
  updateTrainingVideo: (id: string, data: TrainingVideoInput) => patch<TrainingVideo>(`/training-videos/admin/${id}`, data),
  deleteTrainingVideo: (id: string) => delete_<{ deleted: boolean }>(`/training-videos/admin/${id}`),
  companyInterestTrades: () => request<string[]>('/company-interest/trades'),
  submitCompanyInterest: (data: { name: string; activity: string; location: string; trades: string[]; phone: string; email: string; whatsappConsent: boolean; emailConsent: boolean; sourceProposalId: string }) =>
    post<{ id: string; withdrawalToken: string }>('/company-interest', data),
  withdrawCompanyInterest: (token: string) => post<{ withdrawn: boolean }>('/company-interest/withdraw', { token }),
  withdrawCompanyInterestByAdmin: (id: string) => post<{ withdrawn: boolean }>(`/company-interest/admin/${id}/withdraw`),
  companyInterestRetention: () => request<{ due: number; automaticDeletion: boolean }>('/company-interest/admin/retention'),
  companyInterests: () => request<Array<{
    id: string; name: string; activity: string; location: string; trades: string[]; phone: string | null; email: string | null;
    whatsappConsentAt: string | null; emailConsentAt: string | null; withdrawnAt: string | null;
    source: { name?: string; url?: string } | null;
    matches: Array<{ id: string; title: string; deadline: string; trades: string[]; sameLocation: boolean; deliveries: Array<{ channel: 'email' | 'whatsapp'; status: 'sending' | 'sent' | 'failed'; error: string | null }> }>;
  }>>('/company-interest/admin'),
  sendCompanyInterest: (id: string, opportunityId: string, channel: 'email' | 'whatsapp') =>
    post<{ status: 'sent' | 'failed'; error: string | null }>(`/company-interest/admin/${id}/opportunities/${opportunityId}/send`, { channel, approved: true }),
  myCompanies: () => request<MyCompany[]>('/opportunities/company/companies'),
  myFollowedOpportunities: () => request<MyFollowedOpportunity[]>('/opportunities/company/follow-ups'),
  followOpportunityForCompany: (prospectId: string, opportunityId: string) => post<{ id: string }>(`/opportunities/company/companies/${prospectId}/follow-ups/${opportunityId}`),
  declareCompanyFollowUp: (prospectId: string, opportunityId: string, data: { type: CompanyDeclarationType; details: string }) => post<{ id: string }>(`/opportunities/company/companies/${prospectId}/follow-ups/${opportunityId}/declarations`, data),
  myOpportunityContracts: () => request<MyOpportunityContract[]>('/opportunities/contracts'),
  confirmOpportunityContract: (id: string) => post<{ id: string }>(`/opportunities/contracts/${id}/confirm`, { confirmed: true }),
  myOpportunityCommission: (contractId: string) => request<OpportunityCommission | null>(`/opportunities/contracts/${contractId}/commission`),
  opportunityContracts: (prospectId: string, agreementId: string) => request<OpportunityContract[]>(`/opportunities/admin/company-prospects/${prospectId}/agreements/${agreementId}/contracts`),
  opportunityContractGroups: (prospectId: string, followUpId: string) => request<{ id: string; name: string; ownerId: string }[]>(`/opportunities/admin/company-prospects/${prospectId}/follow-ups/${followUpId}/contract-groups`),
  checkOpportunityContractDuplicates: (prospectId: string, reference: string) => post<{ items: OpportunityContractDuplicate[]; truncated: boolean }>(`/opportunities/admin/company-prospects/${prospectId}/contracts/duplicates/check`, { reference }),
  createOpportunityContract: (prospectId: string, agreementId: string, data: { followUpId: string; artisanId: string; groupId: string | null; reference: string; amountExcludingTax: string; currency: string; replacesContractId: string | null }) => post<{ id: string }>(`/opportunities/admin/company-prospects/${prospectId}/agreements/${agreementId}/contracts`, data),
  reviewOpportunityContract: (prospectId: string, agreementId: string, id: string, data: { decision: 'validate'; confirmed: true } | { decision: 'reject'; reason: string }) => post<{ id: string }>(`/opportunities/admin/company-prospects/${prospectId}/agreements/${agreementId}/contracts/${id}/review`, data),
  invalidateOpportunityContract: (prospectId: string, agreementId: string, id: string, reason: string) => post<{ id: string }>(`/opportunities/admin/company-prospects/${prospectId}/agreements/${agreementId}/contracts/${id}/invalidate`, { confirmed: true, reason }),
  opportunityCommission: (contractId: string) => request<OpportunityCommission | null>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission`),
  validateOpportunityCommission: (contractId: string, allocations: { party: 'company' | 'artisan' | 'platform' | 'other'; recipientId: string | null; amount: string }[]) => post<OpportunityCommission>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission/validate`, { confirmed: true, allocations }),
  payOpportunityCommission: (contractId: string, amount: string, paymentReference: string) => post<OpportunityCommission>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission/pay`, { amount, paymentReference }),
  correctOpportunityCommission: (contractId: string, totalAmount: string, reason: string) => post<OpportunityCommission>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission/correct`, { totalAmount, reason }),
  disputeOpportunityCommission: (contractId: string, reason: string) => post<OpportunityCommission>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission/dispute`, { reason }),
  cancelOpportunityCommission: (contractId: string, reason: string) => post<OpportunityCommission>(`/opportunities/admin/company-prospects/contracts/${contractId}/commission/cancel`, { reason }),
  companyProspects: () => request<CompanyProspect[]>('/opportunities/admin/company-prospects'),
  importCcimaCompanies: () => post<{ found: number; imported: number; existing: number; conflicts: number }>('/opportunities/admin/company-prospects/ccima/import', { approved: true }),
  clearCompanyContacts: (id: string) => post<{ cleared: boolean }>(`/opportunities/admin/company-prospects/${id}/contacts/clear`),
  companyRegistrySearch: (prospectId: string) => post<{ id: string; legalName: string }[]>(`/opportunities/admin/company-registry/search/${prospectId}`, {}),
  companyRegistryProfile: (id: string) => post<{ requestId: string; state: string; company: { id: string; legalName: string; active: boolean | null; status: string | null } | null }>('/opportunities/admin/company-registry/profile', { id, approved: true }),
  companyRegistryResult: (requestId: string) => post<{ requestId: string; state: string; company: { id: string; legalName: string; active: boolean | null; status: string | null } | null }>('/opportunities/admin/company-registry/result', { requestId }),
  createCompanyProspect: (data: { name: string; sourceUrl: string; sourceObservedOn?: string | null; activity: string; location: string; trades: string[] }) => post<CompanyProspect>('/opportunities/admin/company-prospects', data),
  checkCompanyProspectDuplicates: (data: { name: string; sourceUrl: string; excludeId?: string }) => post<{ items: CompanyProspectDuplicate[]; truncated: boolean }>('/opportunities/admin/company-prospects/duplicates/check', data),
  reviewCompanyProspect: (id: string, status: 'verified' | 'rejected', revision: number) => post<CompanyProspect>(`/opportunities/admin/company-prospects/${id}/review`, { status, revision }),
  updateCompanyProspect: (id: string, data: CompanyProspectDetails & { revision: number }) => patch<CompanyProspect>(`/opportunities/admin/company-prospects/${id}`, data),
  companyProspectRevisions: (id: string) => request<CompanyProspectRevision[]>(`/opportunities/admin/company-prospects/${id}/revisions`),
  companyOpportunityMatches: (id: string) => request<CompanyOpportunityMatch[]>(`/opportunities/admin/company-prospects/${id}/matches`),
  companyFollowUps: (id: string) => request<CompanyFollowUp[]>(`/opportunities/admin/company-prospects/${id}/follow-ups`),
  createCompanyFollowUp: (id: string, noticeId: string) => post<{ id: string }>(`/opportunities/admin/company-prospects/${id}/follow-ups/notices/${noticeId}`, {}),
  addCompanyFollowUpEvent: (id: string, followUpId: string, data: { type: CompanyFollowUpEventType; details: string }) => post<{ id: string }>(`/opportunities/admin/company-prospects/${id}/follow-ups/${followUpId}/events`, data),
  companyAccounts: (id: string) => request<CompanyAccountLink[]>(`/opportunities/admin/company-prospects/${id}/accounts`),
  companyAccountCandidates: (id: string, query: string) => request<Pick<User, 'id' | 'name' | 'email' | 'role'>[]>(`/opportunities/admin/company-prospects/${id}/accounts/candidates?${new URLSearchParams({ q: query })}`),
  linkCompanyAccount: (id: string, userId: string, evidenceReference: string) => post<{ id: string }>(`/opportunities/admin/company-prospects/${id}/accounts/${userId}`, { evidenceReference, confirmed: true }),
  revokeCompanyAccount: (id: string, linkId: string, reason: string) => post<{ id: string }>(`/opportunities/admin/company-prospects/${id}/accounts/links/${linkId}/revoke`, { reason }),
  companyAgreements: (id: string) => request<CompanyAgreement[]>(`/opportunities/admin/company-prospects/${id}/agreements`),
  createCompanyAgreement: (id: string, data: { agreementReference: string; termsVersion: string; signedOn: string; commissionBasisPoints: number; confirmed: boolean }) => post<CompanyAgreement>(`/opportunities/admin/company-prospects/${id}/agreements`, data),
  revokeCompanyAgreement: (id: string, agreementId: string, reason: string) => post<CompanyAgreement>(`/opportunities/admin/company-prospects/${id}/agreements/${agreementId}/revoke`, { reason }),
  opportunityDisclosures: (agreementId: string) => request<OpportunityDisclosure[]>(`/opportunities/admin/agreements/${agreementId}/disclosures`),
  disclosureRecipients: (agreementId: string, query: string) => request<Pick<User, 'id' | 'name' | 'email' | 'role'>[]>(`/opportunities/admin/agreements/${agreementId}/disclosures/recipients?${new URLSearchParams({ q: query })}`),
  createOpportunityDisclosure: (agreementId: string, opportunityId: string, recipientId: string) => post<{ id: string }>(`/opportunities/admin/agreements/${agreementId}/disclosures/${opportunityId}/recipients/${recipientId}`),
  revokeOpportunityDisclosure: (agreementId: string, disclosureId: string, reason: string) => post<{ id: string }>(`/opportunities/admin/agreements/${agreementId}/disclosures/${disclosureId}/revoke`, { reason }),
  opportunityConfig: () => request<OpportunityConfig>('/opportunities/config'),
  opportunities: (skip = 0) => request<{ items: (Opportunity | RestrictedOpportunity)[]; total: number; take: number }>(`/opportunities?skip=${skip}`),
  opportunity: (id: string) => request<Opportunity>(`/opportunities/${id}`),
  opportunityPreferences: () => request<OpportunityPreferences>('/opportunities/preferences'),
  saveOpportunityPreferences: (data: OpportunityPreferences) => patch<OpportunityPreferences>('/opportunities/preferences', data),
  opportunityGroups: (id: string) => request<OpportunityGroup[]>(`/opportunities/${id}/groups`),
  opportunityRecommendations: (id: string) => request<OpportunityRecommendation[]>(`/opportunities/${id}/recommendations`),
  createOpportunityGroup: (id: string, data: { name: string; description: string; capacity: number }) => post(`/opportunities/${id}/groups`, data),
  joinOpportunityGroup: (id: string) => post(`/opportunities/groups/${id}/join`),
  inviteOpportunityRecommendation: (groupId: string, artisanId: string) => post(`/opportunities/groups/${groupId}/recommendations/${artisanId}/invite`),
  rejectOpportunityRecommendation: (groupId: string, artisanId: string) => post(`/opportunities/groups/${groupId}/recommendations/${artisanId}/reject`),
  reviewOpportunityMember: (id: string, memberId: string, accept: boolean) => post(`/opportunities/groups/${id}/members/${memberId}`, { accept }),
  closeOpportunityGroup: (id: string) => post(`/opportunities/groups/${id}/close`),
  leaveOpportunityGroup: (id: string) => post(`/opportunities/groups/${id}/leave`),
  opportunityAdminDashboard: (status?: string, period?: string) => {
    const query = new URLSearchParams();
    if (status) query.set('status', status);
    if (period) query.set('period', period);
    return request<OpportunityDashboard>(`/opportunities/admin/dashboard${query.size ? `?${query}` : ''}`);
  },
  opportunityAdminNotices: (skip = 0, scope?: 'actionable' | 'other') => request<{ items: Opportunity[]; total: number; take: number }>(`/opportunities/admin/notices?skip=${skip}${scope ? `&scope=${scope}` : ''}`),
  collectOpportunities: () => post<{ id: string; status: string }>('/opportunities/admin/collect'),
  dispatchOpportunityAlerts: () => post<{ processed: number }>('/opportunities/admin/dispatch'),
  createManualOpportunity: (data: { title: string; organization: string; location: string; reference: string; sourceUrl: string; deadline: string | null }) => post<Opportunity>('/opportunities/admin/notices', data),
  analyzeOpportunity: (id: string) => post<Opportunity>(`/opportunities/admin/notices/${id}/analyze`),
  publishOpportunity: (id: string, data: { title: string; organization: string; location: string; summary: string; deadline: string; trades: string[] }) => post<Opportunity>(`/opportunities/admin/notices/${id}/publish`, data),
  archiveOpportunity: (id: string) => post<Opportunity>(`/opportunities/admin/notices/${id}/archive`),

  createArtisanInvitation: (data: { name: string; email: string; phone?: string; whatsappOptIn: boolean }) =>
    post<{ id: string; email: string; expiresAt: string; delivery: { email: boolean; whatsapp: boolean | null; whatsappErrorCode?: string } }>('/artisan-invitations/admin', data),
  previewArtisanInvitation: (token: string) =>
    post<{ name: string; email: string; expiresAt: string }>('/artisan-invitations/preview', { token }),
  submitArtisanProspect: (data: { name: string; email: string; phone?: string; trade: string; region: string; sourceProposalId: string; emailConsent: boolean; whatsappOptIn: boolean }) =>
    post<{ id: string; status: 'pending' }>('/artisan-prospects', data),
  getArtisanProspects: () => request<{
    id: string;
    name: string;
    email: string;
    phone: string | null;
    trade: string;
    region: string;
    sourceProposalId: string;
    sourceGroupName: string;
    sourceGroupUrl: string;
    whatsappOptIn: boolean;
    whatsappOptInAt: string | null;
    emailConsentAt: string;
    status: 'pending' | 'invited' | 'rejected';
    createdAt: string;
  }[]>('/artisan-prospects/admin'),
  artisanSourceLeads: () => request<{
    id: string; source: 'sigemib' | 'minpmeesa'; sourceKey: string; kind: 'artisan' | 'village';
    sourceUrl: string; name: string; location: string; activity: string; contactName: string | null;
    contactPhone: string | null; contactEmail: string | null; contactReviewAt: string | null; contactClearedAt: string | null;
  }[]>('/artisan-prospects/admin/sources'),
  importArtisanSource: (source: 'sigemib' | 'minpmeesa') =>
    post<{ found: number; imported: number; existing: number; conflicts: number }>('/artisan-prospects/admin/sources/import', { source, approved: true }),
  clearArtisanSourceContacts: (id: string) => post<{ cleared: boolean }>(`/artisan-prospects/admin/sources/${id}/contacts/clear`),
  prospectingWhatsAppMessages: (status: 'pending' | 'closed', skip: number) => request<{
    enabled: boolean; count: number; registrationUrl: string | null;
    items: {
      id: string; senderId: string; messageType: string; text: string | null;
      classification: 'interested' | 'declined' | 'other'; receivedAt: string; createdAt: string;
      replyWindowOpen: boolean;
      sourceLeadId: string | null; associatedById: string | null; status: 'pending' | 'closed';
      replyStatus: 'none' | 'sending' | 'submitted' | 'uncertain'; replyText: string | null;
      replyApprovedAt: string | null; replyProviderId: string | null;
      candidates: { id: string; name: string; location: string; kind: 'artisan' | 'village'; source: string }[];
    }[];
  }>(`/admin/prospecting-whatsapp?status=${status}&skip=${skip}`),
  associateProspectingWhatsApp: (id: string, leadId: string) => post<{ associated: boolean }>(`/admin/prospecting-whatsapp/${id}/associate`, { leadId }),
  closeProspectingWhatsApp: (id: string) => post<{ closed: boolean }>(`/admin/prospecting-whatsapp/${id}/close`),
  replyProspectingWhatsApp: (id: string, text: string) => post<{ status: 'submitted' }>(`/admin/prospecting-whatsapp/${id}/reply`, { text, approved: true }),
  askAdminAdvisor: (question: string) => post<{
    topic: 'priorities' | 'matches' | 'followups' | 'whatsapp' | 'email';
    items: { id: string; title: string; evidence: string[]; action: string; href: string }[];
    limitations: string[];
  }>('/agents/admin-advisor', { question }),
  decideArtisanProspect: (id: string, decision: 'invite' | 'reject') =>
    post<{ delivery?: { email: boolean; whatsapp: boolean | null; whatsappErrorCode?: string } }>(`/artisan-prospects/admin/${id}/decision`, { decision }),
  getAgentMetrics: () => request<{
    since: string;
    automationMode: 'shadow' | 'auto';
    agents: { agent: string; runs: number; automatic: number; automaticCompleted: number; completed: number; reviewRequired: number; autonomousRate: number }[];
  }>('/agents/metrics'),
  analyzeProspect: (kind: 'artisan' | 'company', id: string) => post<{
    subject: 'artisan' | 'village' | 'company';
    trades: { trade: string; evidence: string[] }[];
    duplicates: { id: string; name: string; location: string; reasons: string[] }[];
    truncated: boolean;
  }>(`/agents/prospecting/${kind}/${id}`),

  register: (data: { email?: string; phone?: string; password: string; name: string; role: Role; gender?: 'female' | 'male' | 'cooperative' | 'other'; city?: string; district?: string; neighborhood?: string; partnerId?: string; invitationToken?: string }) =>
    post<User & { developmentOtp?: string; accountStatus?: string; verificationEmailSent?: boolean }>('/auth/register', data),

  login: (data: { identifier: string; password: string }) => post<AuthSession>('/auth/login', data),

  verifyPhone: (phone: string, code: string) => post<{ success: boolean; message: string; user: User }>('/auth/verify-phone', { phone, code }),

  resendPhoneVerification: (phone: string) => post<{ success: boolean; message: string; developmentOtp?: string }>('/auth/resend-phone-verification', { phone }),

  verifyEmail: (token: string) => post<{ success: boolean; message: string; user: User }>('/auth/verify-email', { token }),

  resendVerification: (email?: string) => post<{ success: boolean; message: string }>('/auth/resend-verification', { email }),

  forgotPassword: (email: string) => post<{ success: boolean; message: string }>('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string) => post<{ success: boolean; message: string }>('/auth/reset-password', { token, password }),

  changePassword: (currentPassword: string, newPassword: string) =>
    post<{ success: boolean; message: string }>('/users/me/change-password', { currentPassword, newPassword }),

  assistantGenerate: (data: { task: string; input: string; language?: 'fr' | 'en'; context?: string }) =>
    post<{ content: string; provider: 'ai' | 'local' }>('/assistant/generate', data),

  assistantSuggestClientRequest: (data: { description: string; category?: string; city?: string; district?: string; neighborhood?: string; budgetMin?: number; budgetMax?: number; requestType?: 'personal' | 'business'; organizationName?: string; requestedQuantity?: number; language?: 'fr' | 'en' }) =>
    post<{ content: string; provider: 'ai' | 'local' }>('/assistant/suggest-client-request', data),

  assistantSuggestOpportunityReply: (data: { description: string; category: string; city: string; neighborhood?: string | null; budgetMin?: number | null; budgetMax?: number | null; requestedDate?: string | null; language?: 'fr' | 'en' }) =>
    post<{ content: string; provider: 'ai' | 'local' }>('/assistant/suggest-opportunity-reply', data),

  assistantSuggestAdminReply: (data: { input?: string; context?: string; language?: 'fr' | 'en' }) =>
    post<{ content: string; provider: 'ai' | 'local' }>('/assistant/suggest-admin-reply', data),

  assistantSuggestText: (data: { task: 'listing_description' | 'service_description' | 'institution_resource' | 'institution_program'; input: string; context?: string; language?: 'fr' | 'en' }) =>
    post<{ content: string; provider: 'ai' | 'local' }>('/assistant/suggest-text', data),

  assistantGenerateImage: async (data: { prompt: string; style: string; language?: 'fr' | 'en'; referenceImage?: File }) => {
    const form = new FormData();
    form.append('prompt', data.prompt);
    form.append('style', data.style);
    if (data.language) form.append('language', data.language);
    if (data.referenceImage) form.append('referenceImage', data.referenceImage);
    return request<{ imageUrl: string; label: string; quota: { used: number; limit: number; remaining: number } }>('/assistant/generate-image', { method: 'POST', body: form });
  },
  assistantAnalyzePhoto: async (photo: File, declaredTrade: string, language: 'fr' | 'en' = 'fr') => {
    const form = new FormData();
    form.append('photo', photo);
    form.append('declaredTrade', declaredTrade);
    form.append('language', language);
    return request<{ probableTrade: string; qualityScore: number; issues: string[]; recommendations: string[]; tradeCoherence: 'coherent' | 'uncertain' | 'incoherent'; authenticityAssessment: 'not_verifiable_from_image_alone'; optimizedCaption: string; limitations: string; provider: 'ai' }>('/assistant/analyze-photo', { method: 'POST', body: form });
  },
  assistantImageQuota: () => request<{ planSlug: string | null; limit: number; used: number; remaining: number; subscriptionId: string | null }>('/assistant/image-quota'),

    updateProfile: (id: string, data: { name?: string; phone?: string; whatsappPhone?: string; location?: string; bio?: string; avatarUrl?: string; city?: string; district?: string; neighborhood?: string }) => patch<User>(`/users/${id}`, data),

    updateArtisanFormalization: (data: Pick<User, 'hasRccm' | 'hasNiu' | 'hasProfessionalArtisanCard' | 'hasProfessionalAccount' | 'hasFixedWorkshop'>) =>
      patch<User>('/users/me/formalization', data),

    uploadAvatar: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return request<{ avatarUrl: string }>('/users/avatar', { method: 'POST', body: form });
    },

    getUser: (id: string) => request<User>(`/users/${id}`),

  sendContactMessage: async (data: { name: string; email: string; subject: string; message: string; city?: string; neighborhood?: string }, files: File[] = []) => {
    const form = new FormData();
    Object.entries(data).forEach(([key, value]) => form.append(key, value ?? ''));
    files.forEach((file) => form.append('files', file));
    return request<{ sent: boolean; message: string }>('/contact', { method: 'POST', body: form });
  },

  listings: (
    params: {
      q?: string;
      category?: string;
      type?: string;
      audience?: 'women' | 'cooperatives';
      city?: string;
      neighborhood?: string;
      minPrice?: number;
      maxPrice?: number;
      skip?: number;
      take?: number;
    } = {},
  ) => {
    const search = new URLSearchParams(
      Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== '' && value !== null)
        .map(([key, value]) => [key, String(value)]),
    );
    return request<Paginated<Listing>>(`/listings?${search}`);
  },

  listing: (id: string) => request<Listing>(`/listings/${id}`),

  sponsorListing: (id: string) => post<Listing>(`/listings/${id}/sponsor`),

  stopSponsoringListing: (id: string) => post<Listing>(`/listings/${id}/sponsor/stop`),

  sellerListings: (sellerId: string) => request<Listing[]>(`/listings/seller/${sellerId}`),

  createListing: (data: Partial<Listing>) => post<Listing>('/listings', data),

  updateListing: (id: string, data: Partial<Listing>) => patch<Listing>(`/listings/${id}`, data),

  deleteListing: (id: string) => request<{ success: boolean }>(`/listings/${id}`, { method: 'DELETE' }),

  uploadListingImage: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ imageUrl: string }>('/listings/upload', {
      method: 'POST',
      body: form,
      // request() laisse le navigateur générer le multipart boundary pour un FormData.
    });
  },

  uploadListingImages: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    return request<{ imageUrls: string[] }>('/listings/upload-multiple', { method: 'POST', body: form });
  },

  // Le serveur calcule le montant et la commission à partir de l'annonce.
  createOrder: (data: {
    listingId: string;
    quantity: number;
    paymentMethod: 'cash' | 'momo' | 'orange_money' | 'card';
    deliveryMethod: 'workshop' | 'home' | 'carrier';
    deliveryAddress?: string;
    deliveryLatitude?: number;
    deliveryLongitude?: number;
  }) => post<Order>('/orders', data),

  createListingOffer: (data: {
    listingId: string;
    quantity: number;
    offeredUnitPrice: number;
    message?: string;
    paymentMethod: 'cash' | 'momo' | 'orange_money' | 'card';
    deliveryMethod: 'workshop' | 'home' | 'carrier';
    deliveryAddress?: string;
  }) => post<ListingOffer>('/orders/offers', data),

  buyerListingOffers: () => request<ListingOffer[]>('/orders/offers/buyer'),
  sellerListingOffers: () => request<ListingOffer[]>('/orders/offers/seller'),
  counterListingOffer: (id: string, unitPrice: number, message?: string) =>
    patch<ListingOffer>(`/orders/offers/${id}/counter`, { unitPrice, message }),
  acceptListingOffer: (id: string) => patch<Order>(`/orders/offers/${id}/accept`, {}),
  rejectListingOffer: (id: string) => patch<ListingOffer>(`/orders/offers/${id}/reject`, {}),

  buyerOrders: (buyerId: string) => request<Paginated<Order>>(`/orders/buyer/${buyerId}`),

  downloadInvoice: (orderId: string) => downloadProtectedFile(`/invoices/order/${orderId}/pdf`, `facture-${orderId.slice(0, 8)}.pdf`),

  sellerOrders: (sellerId: string) => request<Paginated<Order>>(`/orders/seller/${sellerId}`),

  updateOrderStatus: (id: string, status: Order['status']) =>
    patch<Order>(`/orders/${id}/status`, { status }),

  confirmCash: (orderId: string) => post<Payment>(`/payments/order/${orderId}/confirm-cash`),

  confirmOrangeMoneyTest: (orderId: string) =>
    post<Payment>(`/payments/order/${orderId}/orange-money/confirm-test`),

  initiateMomoPayment: (orderId: string, payerPhone: string) =>
    post<Payment & { paymentReference?: string | null; redirectUrl?: string | null }>(`/payments/order/${orderId}/momo/initiate`, { payerPhone }),

  confirmMomoPayment: (orderId: string) =>
    post<Payment>(`/payments/order/${orderId}/momo/confirm`),

  getSubscriptionPlans: () => request<Array<{ id: string; name: string; slug: string; price: number; currency: string; durationDays: number; description?: string | null; features?: string[]; sortOrder?: number }>>('/subscriptions/plans'),

  getPlanStatus: () =>
    request<{ premium: boolean; planName: string; planSlug: string | null; endDate: string | null; listingLimit: number | null; paymentStatus: 'pending' | 'not_required' | null; amountDue: number }>('/subscriptions/status'),
  getSubscriptionCapabilities: () => request<{ promotionPilotEnabled: boolean }>('/subscriptions/capabilities'),
  activateSubscriptionWithPromotion: (planId: string, promotionCode: string) => post<{ id: string; status: string; paymentStatus: 'pending' | 'not_required'; amount: number; discountPercent: number }>('/subscriptions/activate-promotion/' + planId, { promotionCode }),

  createSubscription: (planId: string, payerPhone: string, paymentMethod: 'momo' | 'orange_money' | 'card', promotionCode?: string) => post<{ id: string; status: string; paymentReference?: string | null; redirectUrl?: string | null; amount: number; currency: string; planId: string; discountPercent?: number; originalAmount?: number }>('/subscriptions/create/' + planId, { payerPhone, paymentMethod, promotionCode }),

  confirmSubscriptionPayment: (referenceId: string) =>
    post<{ id: string; status: string; paymentReference?: string | null; amount: number; currency: string; planId: string }>(`/subscriptions/confirm/${encodeURIComponent(referenceId)}`),

  getMomoPaymentCallback: (referenceId: string) =>
    request<{ status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED'; amount: number; currency: string; externalId: string; referenceId?: string; transactionId?: string; message?: string }>(`/momo/payment/callback?referenceId=${encodeURIComponent(referenceId)}`),

  createReview: (data: { orderId: string; rating: number; comment: string }) =>
    post<Review>('/reviews', data),

  orderReview: (orderId: string) => request<Review | null>(`/reviews/order/${orderId}`),

  sellerRating: (sellerId: string) =>
    request<{ average: number | null; count: number }>(`/reviews/rating/${sellerId}`),

  sellerReviews: (sellerId: string) => request<Paginated<Review>>(`/reviews/recipient/${sellerId}`),

  threads: () => request<Thread[]>('/messages/threads'),

  conversation: (otherUserId: string) =>
    request<Paginated<Message>>(`/messages/conversation/${otherUserId}`),

  sendMessage: (data: { recipientId?: string; orderId?: string; serviceOrderId?: string; content: string }) =>
    post<Message>('/messages', data),

  serviceOrderConversation: (serviceOrderId: string) =>
    request<Paginated<Message>>(`/messages/service-order/${serviceOrderId}`),

  uploadServiceAttachment: async (serviceOrderId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<Message>(`/messages/service-order/${serviceOrderId}/attachments`, { method: 'POST', body: form });
  },

  unreadCount: () => request<{ unreadCount: number }>('/messages/unread'),

  adminOverview: () => request<AdminOverview>('/admin/overview'),

  adminUsers: () => request<User[]>('/admin/users'),

  adminCreateUser: (data: { name: string; email: string; password: string; role: Role; gender?: 'female' | 'male' | 'cooperative' | 'other' }) =>
    post<User>('/admin/users', data),

  adminListings: () => request<Listing[]>('/admin/listings'),

  adminOrders: () => request<Order[]>('/admin/orders'),

  adminSubscriptions: () => request<AdminSubscription[]>('/admin/subscriptions'),
  adminPromotionCodes: () => request<Array<{ id: string; code: string; discountPercent: number; active: boolean; expiresAt: string | null; usedCount: number; maxUses: number | null; allowedPlanSlugs: string[] | null; createdAt: string }>>('/subscriptions/admin/promotion-codes'),
  adminCreatePromotionCode: (data: { code: string; discountPercent: number; expiresAt?: string | null; maxUses?: number | null; allowedPlanSlugs?: string[] | null }) => post('/subscriptions/admin/promotion-codes', data),
  adminSetPromotionCodeActive: (id: string, active: boolean) => patch(`/subscriptions/admin/promotion-codes/${id}/status`, { active }),

  adminCancelOrder: (id: string) => patch<Order>(`/admin/orders/${id}/cancel`, {}),

  adminRefundOrder: (id: string) => patch<Order>(`/admin/orders/${id}/refund`, {}),

  adminSetListingStatus: (id: string, status: Listing['status']) =>
    patch<Listing>(`/admin/listings/${id}/status`, { status }),

  adminSetUserRole: (id: string, role: Role) =>
    patch<User>(`/admin/users/${id}/role`, { role }),

  adminSetUserStatus: (id: string, isActive: boolean) =>
    patch<User>(`/admin/users/${id}/status`, { isActive }),

  adminSetPartnerCommission: (id: string, rate: number | null) =>
    patch<User>(`/admin/users/${id}/partner-commission`, { rate }),

  adminSendPasswordReset: (id: string) =>
    post<{ success: boolean; message: string }>(`/admin/users/${id}/send-password-reset`, {}),

  adminDeleteUser: (id: string) => delete_<void>(`/admin/users/${id}`),

  institutionResources: () => request<InstitutionalResource[]>('/institutions/resources'),

  institutionPartners: () => request<Array<{ id: string; name: string; city: string | null; district: string | null }>>('/institutions/partners'),

  createPartnershipRequest: (data: {
    organizationName: string;
    contactName: string;
    email: string;
    phone?: string;
    city?: string;
    district?: string;
    message: string;
  }) => post<{ success: boolean; message: string; requestId: string }>('/institutions/partnership-requests', data),

  institutionPrograms: () => request<InstitutionalProgram[]>('/institutions/programs'),

  institutionMyResources: () => request<InstitutionalResource[]>('/institutions/my-resources'),

  institutionMyPrograms: () => request<InstitutionalProgram[]>('/institutions/my-programs'),

  institutionDashboard: (filters: InstitutionGeography = {}) => request<InstitutionDashboard>(`/institutions/dashboard${institutionQuery(filters)}`),
  institutionImpact: (filters: InstitutionGeography = {}, period: 'month' | 'quarter' | 'year' = 'month') => {
    const query = institutionQuery(filters);
    return request<InstitutionImpact>(`/institutions/impact${query}${query ? '&' : '?'}period=${period}`);
  },
  institutionComparison: (zones: string[]) =>
    zones.length
      ? request<InstitutionComparison>(`/institutions/comparison?zones=${encodeURIComponent(zones.join(','))}`)
      : Promise.resolve({ zones: [] }),
  institutionArtisans: (filters: InstitutionGeography = {}) => request<InstitutionArtisan[]>(`/institutions/artisans${institutionQuery(filters)}`),
  institutionGeography: () => request<{ city: string; district: string | null; neighborhood: string | null }[]>('/institutions/geography'),

  institutionFormalizations: () => request<ArtisanFormalization[]>('/institutions/formalizations'),
  adminFormalizations: () => request<ArtisanFormalization[]>('/admin/formalizations'),

  adminPartnershipRequests: () => request<PartnershipRequest[]>('/admin/partnership-requests'),

  adminReviewPartnershipRequest: (id: string, status: 'in_review' | 'approved' | 'rejected', notes?: string) =>
    patch<PartnershipRequest>(`/admin/partnership-requests/${id}/status`, { status, notes }),
  adminReviewFormalization: (id: string, status: ArtisanFormalization['status'], notes?: string) =>
    patch<ArtisanFormalization>(`/admin/formalizations/${id}/status`, { status, notes }),

  institutionCreateResource: (data: { title: string; description: string; type: ResourceType; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) =>
    post<InstitutionalResource>('/institutions/resources', data),

  institutionUploadMedia: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    return request<{ imageUrls: string[]; videoUrls: string[]; pdfUrls: string[] }>('/institutions/upload-media', { method: 'POST', body: form });
  },

  institutionCreateProgram: (data: { title: string; description: string; type: ProgramType; eligibility?: string; budget?: number; interventionZone?: string; startDate?: string; endDate?: string; objectives?: string; targetBeneficiaries?: string; impactIndicators?: string[]; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) =>
    post<InstitutionalProgram>('/institutions/programs', data),

  institutionUpdateResource: (id: string, data: Partial<{ title: string; description: string; type: ResourceType; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[] }>) =>
    patch<InstitutionalResource>(`/institutions/resources/${id}`, data),

  institutionUpdateProgram: (id: string, data: Partial<{ title: string; description: string; type: ProgramType; eligibility?: string; budget?: number; interventionZone?: string; startDate?: string; endDate?: string; objectives?: string; targetBeneficiaries?: string; impactIndicators?: string[]; imageUrls?: string[]; videoUrls?: string[]; status?: 'active' | 'closed' }>) =>
    patch<InstitutionalProgram>(`/institutions/programs/${id}`, data),

  institutionDeleteResource: (id: string) =>
    delete_<void>(`/institutions/resources/${id}`),

  institutionDeleteProgram: (id: string) =>
    delete_<void>(`/institutions/programs/${id}`),

  applyToProgram: (programId: string, motivation: string) =>
    post(`/program-applications/${programId}`, { motivation }),

  myProgramApplications: () => request<ProgramApplication[]>(`/program-applications/mine`),

  institutionApplications: () => request<ProgramApplication[]>('/program-applications/institution'),

  institutionReviewApplication: (id: string, status: ProgramApplicationStatus, notes?: string) =>
    patch<ProgramApplication>(`/program-applications/${id}/status`, { status, notes }),

  /** Villes et quartiers réellement couverts par des boutiques actives. */
  publicLocations: () =>
    request<{ label: string; count: number; neighborhoods: { label: string; count: number }[] }[]>('/shops/public/locations'),

  shopPublic: async (id: string) => {
    return request<{ shop: Shop & { priceRange?: { min: number; max: number } | null; averageDelayDays?: number | null; memberSince?: string | null }; listings: Listing[]; services?: Service[] }>(`/shops/${id}/public`);
  },

  /** Annuaire public d'artisans (boutiques actives) utilisé sur l'accueil et la recherche. */
  publicArtisans: (
    params: {
      take?: number;
      q?: string;
      city?: string;
      neighborhood?: string;
      category?: string;
      verified?: boolean;
      minRating?: number;
      availability?: 'available' | 'busy' | 'unavailable';
      maxPrice?: number;
      maxResponseMinutes?: number;
      includeResponseStats?: boolean;
      latitude?: number;
      longitude?: number;
      maxDistanceKm?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.take) query.set('take', String(params.take));
    if (params.q) query.set('q', params.q);
    if (params.city) query.set('city', params.city);
    if (params.neighborhood) query.set('neighborhood', params.neighborhood);
    if (params.category) query.set('category', params.category);
    if (params.verified) query.set('verified', 'true');
    if (params.minRating) query.set('minRating', String(params.minRating));
    if (params.availability) query.set('availability', params.availability);
    if (params.maxPrice !== undefined) query.set('maxPrice', String(params.maxPrice));
    if (params.maxResponseMinutes !== undefined) query.set('maxResponseMinutes', String(params.maxResponseMinutes));
    if (params.includeResponseStats) query.set('responseStats', 'true');
    if (params.latitude !== undefined) query.set('latitude', String(params.latitude));
    if (params.longitude !== undefined) query.set('longitude', String(params.longitude));
    if (params.maxDistanceKm !== undefined) query.set('maxDistanceKm', String(params.maxDistanceKm));
    const suffix = query.toString();
    return request<PublicArtisan[]>(`/shops/public${suffix ? `?${suffix}` : ''}`);
  },

  institutionReviewFormalization: (id: string, status: ArtisanFormalization['status'], notes?: string) =>
    patch<ArtisanFormalization>(`/institutions/formalizations/${id}/status`, { status, notes }),

  uploadFormalizationDocuments: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    return request<{ documentUrls: string[] }>('/institutions/formalizations/upload-documents', { method: 'POST', body: form });
  },

  myFormalization: () => request<ArtisanFormalization | null>('/institutions/formalizations/me'),

  updateMyFormalizationDocuments: (documentUrls: string[]) =>
    patch<ArtisanFormalization>('/institutions/formalizations/me/documents', { documentUrls }),

  submitFormalization: (data: { businessName: string; registrationNumber?: string; taxId?: string; documentsUrl?: string }) =>
    post<ArtisanFormalization>('/institutions/formalizations', data),

  // --- Boutiques (workflow vendeur) ---

  createShop: (data: {
    type: ShopType;
    name: string;
    description: string;
    category?: string;
    city?: string;
    district?: string;
    neighborhood?: string;
    market?: string;
    latitude?: number;
    longitude?: number;
    mobileMoneyNumber: string;
    momoNumber?: string;
    orangeMoneyNumber?: string;
    mobileMoneyProvider?: 'momo' | 'orange_money' | 'both';
    deliveryMode: 'workshop' | 'home';
    deliveryMethods?: ('workshop' | 'home' | 'carrier')[];
    kycDocuments: { label: string; url: string; publicId?: string; resourceType?: string; format?: string }[];
    isWomenLed?: boolean;
    isCooperative?: boolean;
  }) => post<Shop>('/shops', data),

  uploadKycDocument: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ url: string; publicId?: string; resourceType?: string; format?: string }>('/shops/kyc/upload', {
      method: 'POST',
      body: form,
    });
  },

  adminKycUrl: (shopId: string, label: string) =>
    request<{ url: string }>(`/shops/admin/${shopId}/kyc-url?label=${encodeURIComponent(label)}`),

  myShops: () => request<Shop[]>('/shops/mine'),

  myShopMetrics: () => request<Record<string, { views: number; whatsappContactClicks: number; whatsappShareClicks: number }>>('/shops/mine/metrics'),

  shopMetrics: (id: string) => request<{ views: number; whatsappContactClicks: number; whatsappShareClicks: number }>(`/shops/${id}/metrics`),

  incrementShopMetric: (id: string, metric: 'views' | 'whatsappContactClicks' | 'whatsappShareClicks', delta = 1) =>
    post<{ views: number; whatsappContactClicks: number; whatsappShareClicks: number }>(`/shops/${id}/metrics`, { metric, delta }),

  updateShop: (id: string, data: { name?: string; description?: string; category?: string; availability?: 'available' | 'busy' | 'unavailable'; city?: string; district?: string; neighborhood?: string; market?: string; latitude?: number; longitude?: number; deliveryMode?: 'workshop' | 'home'; deliveryMethods?: ('workshop' | 'home' | 'carrier')[]; mobileMoneyNumber?: string; momoNumber?: string; orangeMoneyNumber?: string; mobileMoneyProvider?: 'momo' | 'orange_money' | 'both'; isWomenLed?: boolean; isCooperative?: boolean }) =>
    patch<Shop>(`/shops/${id}`, data),

  setShopActive: (id: string, active: boolean) => patch<Shop>(`/shops/${id}/status`, { active }),

  adminShops: () => request<Shop[]>('/admin/shops'),

  adminReviewShop: (id: string, approve: boolean, reason?: string) =>
    patch<Shop>(`/admin/shops/${id}/review`, { approve, reason }),

  adminSetShopStatus: (id: string, status: 'active' | 'suspended') =>
    patch<Shop>(`/admin/shops/${id}/status`, { status }),

  adminSetShopIdentityVerified: (id: string, verified: boolean) =>
    patch<Shop>(`/admin/shops/${id}/identity`, { verified }),

  // --- Signalements et modération ---

  createReport: (data: { targetType: ReportTargetType; targetId: string; reason: ReportReason; details?: string }) =>
    post<Report>('/reports', data),

  myReports: () => request<Report[]>('/reports/mine'),

  adminReports: (status?: ReportStatus) =>
    request<Report[]>(`/reports/admin${status ? `?status=${status}` : ''}`),

  adminModerateReport: (id: string, status: ReportStatus, notes?: string) =>
    patch<Report>(`/reports/admin/${id}`, { status, notes }),

  analyticsFunnel: (days = 30) => request<AnalyticsFunnel>(`/analytics/funnel?days=${days}`),

  adminDeleteShop: (id: string) => delete_<void>(`/admin/shops/${id}`),

  adminDeleteListing: (id: string) => delete_<void>(`/admin/listings/${id}`),

  // --- Workflow escrow Orange Money ---

  startWebpayment: (orderId: string, payerPhone: string) =>
    post<{ reference: string; transactionId: string; authorizationUrl?: string | null; status: 'PENDING' | 'SUCCESS'; message?: string }>(
      `/payments/order/${orderId}/webpayment`,
      { payerPhone },
    ),

  startNotchPayPayment: (
    orderId: string,
    method: 'momo' | 'orange_money' | 'card',
    payerPhone: string,
    customerDetails?: { name: string; email: string; address: string; city: string },
  ) =>
    post<{ reference: string; transactionId: string; authorizationUrl?: string | null; status: 'PENDING' | 'SUCCESS'; message?: string }>(
      `/payments/order/${orderId}/notchpay`,
      { method, payerPhone, customerDetails },
    ),

  getNotchPayStatus: (orderId: string) =>
    request<{ status: 'PENDING' | 'SUCCESS' | 'FAILED'; paymentStatus: Payment['status']; message?: string }>(
      `/payments/notchpay/status/${orderId}`,
    ),

  confirmAvailability: (orderId: string) =>
    post<Order>(`/payments/order/${orderId}/confirm-availability`),

  rejectAvailability: (orderId: string) =>
    post<{ refunded: boolean }>(`/payments/order/${orderId}/reject-availability`),

  carrierVerify: (orderId: string, pickedUp: boolean, conform: boolean) =>
    post<{ refunded: boolean }>(`/payments/order/${orderId}/carrier-verify`, { pickedUp, conform }),

  confirmReception: (orderId: string) =>
    post<Order>(`/payments/order/${orderId}/confirm-reception`),

  disburse: (orderId: string) => post<Payment>(`/payments/order/${orderId}/disbursement`),

  refundOrder: (orderId: string) => post<{ refunded: boolean }>(`/payments/order/${orderId}/refund`),

  createDeliveryRide: (orderId: string) =>
    post<{ trackingId: string; status: Order['deliveryStatus']; carrierName: string; estimatedCost?: number; trackingUrl?: string }>(`/delivery/orders/${orderId}/ride`),

  getDeliveryStatus: (orderId: string) =>
    request<{ trackingId: string; status: Order['deliveryStatus']; carrierName: string; estimatedCost?: number; trackingUrl?: string }>(`/delivery/orders/${orderId}/status`),

  // --- Notifications ---

  notifications: (skip = 0, take = 30, search = '') =>
    request<NotificationsResponse>(`/notifications?skip=${skip}&take=${take}&q=${encodeURIComponent(search)}`),

  notificationsUnread: () => request<{ unreadCount: number }>('/notifications/unread'),

  notificationsOpportunitiesUnread: () => request<{ unreadCount: number }>('/notifications/opportunities/unread'),

  markOpportunityNotificationsRead: () => post<{ success: boolean }>('/notifications/opportunities/read-all'),

  markNotificationRead: (id: string) => patch<{ success: boolean }>(`/notifications/${id}/read`, {}),

  markAllNotificationsRead: () => post<{ success: boolean }>('/notifications/read-all'),

  downloadInstitutionReport: async (filters: InstitutionGeography = {}) => {
    const res = await fetch(`${API_URL}/institutions/report.csv${institutionQuery(filters)}`, {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    });
    if (!res.ok) throw new ApiError('Le rapport ne peut pas être téléchargé.', res.status);
    return res.blob();
  },

  downloadInstitutionExcel: (filters: InstitutionGeography = {}) =>
    downloadProtectedFile(`/institutions/report.xlsx${institutionQuery(filters)}`, 'rapport-institution.xls'),

  downloadInstitutionPdf: (filters: InstitutionGeography = {}) =>
    downloadProtectedFile(`/institutions/report.pdf${institutionQuery(filters)}`, 'rapport-institution.pdf'),

  // --- Services (Artisans) ---
  getApprovedServices: (limit: number = 20, skip: number = 0, filters: { q?: string; category?: string; city?: string } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), skip: String(skip) });
    if (filters.q) params.set('q', filters.q);
    if (filters.category) params.set('category', filters.category);
    if (filters.city) params.set('city', filters.city);
    return request(`/services?${params}`);
  },

  searchServices: (query: string, category?: string, limit: number = 20) =>
    request(`/services/search?q=${encodeURIComponent(query)}&category=${category || ''}&limit=${limit}`),

  getServicesByCategory: (category: string) =>
    request(`/services/category/${category}`),

  getService: (id: string) =>
    request<Service>(`/services/${id}`),

  createService: (data: { title: string; description: string; price?: number; priceMin?: number; priceMax?: number; estimatedDays: number; category: string; tags?: string[]; fileUrls?: string[]; videoUrls?: string[]; externalUrls?: string[] }) =>
    post(`/services`, data),

  getMyServices: () =>
    request<Service[]>(`/services/me/list`),

  uploadServiceImages: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    return request<{ imageUrls: string[] }>('/services/upload-images', { method: 'POST', body: form });
  },

  uploadServiceVideos: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    return request<{ videoUrls: string[] }>('/services/upload-videos', { method: 'POST', body: form });
  },

  updateService: (id: string, data: Partial<{ title: string; description: string; price?: number; priceMin?: number; priceMax?: number; estimatedDays: number; category: string; tags?: string[]; fileUrls?: string[]; videoUrls?: string[]; externalUrls?: string[] }>) =>
    patch(`/services/${id}`, data),

  publishService: (id: string) =>
    post(`/services/${id}/publish`, {}),

  sponsorService: (id: string) => post(`/services/${id}/sponsor`, {}),
  stopSponsoringService: (id: string) => post(`/services/${id}/sponsor/stop`, {}),

  deleteService: (id: string) =>
    delete_(`/services/${id}`),

    // Admin service validation endpoints
    getServiceDashboardStats: () =>
      request(`/services/admin/dashboard-stats`),

    getPendingValidationServices: () =>
      request(`/services/admin/pending-validation`),

    getValidationRequestedServices: () =>
      request(`/services/admin/validation-requested`),

    approveService: (id: string) =>
      post(`/services/admin/${id}/approve`, {}),

    rejectService: (id: string, feedback: string) =>
      post(`/services/admin/${id}/reject`, { feedback }),

    requestServiceRevision: (id: string, feedback: string) =>
      post(`/services/admin/${id}/request-revision`, { feedback }),

    getServiceValidationHistory: () => request(`/services/admin/validation-history`),

    exportServicesCsv: () =>
      request<string>(`/services/admin/export.csv`),

    createServiceOrder: (data: {
      serviceId: string;
      projectObjective: string;
      options?: Record<string, unknown>;
      inspirationLinks?: string;
      budgetMin?: number;
      budgetMax?: number;
      requestedDate?: string;
      deliveryMethod: 'home' | 'workshop' | 'carrier';
      deliveryAddress?: string;
      deliveryLatitude?: number;
      deliveryLongitude?: number;
      fileUrls?: string[];
      clientConfirmed: boolean;
      termsAccepted: boolean;
    }) => post(`/service-orders`, data),

    uploadServiceOrderFiles: async (id: string, files: File[]) => {
      const form = new FormData();
      files.forEach((file) => form.append('files', file));
      return request(`/service-orders/${id}/files`, { method: 'POST', body: form });
    },

    getMyServiceOrders: () => request(`/service-orders/mine`),

    resubmitServiceOrderDetails: (id: string, data: {
      projectObjective: string;
      options?: Record<string, unknown>;
      inspirationLinks?: string;
      budgetMin?: number;
      budgetMax?: number;
      requestedDate?: string;
      deliveryMethod: 'home' | 'workshop' | 'carrier';
      deliveryAddress?: string;
    }) => post(`/service-orders/${id}/client/resubmit-details`, data),

    qualifyCustomerRequest: (data: { category?: string; city: string; district?: string; neighborhood?: string; description: string; budgetMin?: number; budgetMax?: number; requestedDate?: string; contactPreference?: 'platform' | 'whatsapp' | 'both'; contactPhone?: string; requestType?: 'personal' | 'business'; organizationName?: string; requestedQuantity?: number }) => post<
      | { status: 'needs_information'; missingFields: string[]; message: string }
      | { status: 'ready'; request: { id: string }; qualification: { category: string; city: string; district?: string; neighborhood?: string; description: string; confidence: number }; automation: { mode: 'shadow' | 'auto'; distribution: 'completed' | 'review_required' | 'no_match' } }
    >('/agents/qualification', data),
    distributeCustomerRequest: (requestId: string, artisanIds?: string[]) => post<{
      success: boolean;
      contactedArtisanIds: string[];
      alreadyDistributed?: boolean;
    }>('/agents/distribution', { requestId, artisanIds }),
    followUpCustomerRequest: (requestId: string, action: 'mark-delivered' | 'complete') => post<
      | { status: 'delivered'; request: { id: string }; nextAction: 'invite-review'; message: string }
      | { status: 'completed'; request: { id: string }; message: string }
    >('/agents/follow-up', { requestId, action }),

    uploadCustomerRequestPhotos: async (id: string, files: File[]) => {
      const form = new FormData();
      files.forEach((file) => form.append('files', file));
      return request(`/customer-requests/${id}/photos`, { method: 'POST', body: form });
    },
    getMyCustomerRequests: () => request<{ id: string; category: string; city: string; description: string; requestType?: 'personal' | 'business'; organizationName?: string | null; requestedQuantity?: number | null; contactedArtisanIds?: string[] | null; status: CustomerRequestStatus; adminReply?: string | null; adminRepliedAt?: string | null; deliveredAt?: string | null; paymentStatus?: 'unpaid' | 'pending' | 'paid'; paymentMethod?: 'momo' | 'cash' | null; paymentAmount?: number | null; responses?: { artisanId: string; artisan?: { name?: string; phone?: string; whatsappPhone?: string } | null; price?: number; days?: number; message: string; status?: 'accepted' | 'rejected' }[] }[]>('/customer-requests/mine'),
    getAdminUnmatchedCustomerRequests: () => request<{ id: string; category: string; city: string; neighborhood?: string | null; description: string; requestType?: 'personal' | 'business'; organizationName?: string | null; requestedQuantity?: number | null; budgetMin?: number | null; budgetMax?: number | null; requestedDate?: string | null; createdAt: string; contactedArtisanIds?: string[]; adminReply?: string | null; adminRepliedAt?: string | null; client?: { id: string; name?: string | null; email?: string } | null }[]>('/customer-requests/admin/unmatched'),
    getAdminCustomerRequestDemandSummary: () => request<{ totalRequests: number; totalUnmatched: number; demands: { category: string; city: string; requests: number; unmatched: number; latestRequestAt: string }[] }>('/customer-requests/admin/demand-summary'),
    getAdminRequestsAwaitingResponses: () => request<{ id: string; category: string; city: string; neighborhood?: string | null; description: string; status: CustomerRequestStatus; createdAt: string; contactedArtisanIds: string[]; pendingArtisanIds: string[]; relaunchableArtisanIds: string[]; pendingArtisans: { id: string; name: string | null }[]; responses: { artisanId: string }[]; client: { id: string; name: string | null; email: string } | null }[]>('/customer-requests/admin/awaiting-responses'),
    remindAdminRequestArtisans: (id: string) => post<{ success: boolean; notifiedCount: number; pendingCount: number }>(`/customer-requests/admin/${id}/remind-unanswered`, {}),
    getBusinessRequestArtisanCandidates: (id: string) => request<{ id: string; name?: string | null; location?: string | null }[]>(`/customer-requests/admin/${id}/artisan-candidates`),
    assignBusinessRequestArtisans: (id: string, artisanIds: string[]) => post<{ success: boolean; contactedArtisanIds: string[] }>(`/customer-requests/admin/${id}/assign-artisans`, { artisanIds }),
    replyToUnmatchedCustomerRequest: (id: string, message: string) => post<{ success: boolean; adminReply: string; adminRepliedAt: string }>(`/customer-requests/admin/${id}/reply`, { message }),
    getGroupConnectors: () => request<{
      connectors: {
        id: string;
        platform: 'meta' | 'whatsapp' | 'linkedin' | 'google';
        enabled: boolean;
        keywords: string[];
        region: string | null;
        lastSearchAt: string | null;
        adapterAvailable: boolean;
      }[];
      proposals: {
        id: string;
        platform: 'meta' | 'whatsapp' | 'linkedin' | 'google';
        externalId: string;
        name: string;
        url: string;
        description: string | null;
        region: string | null;
        relevanceScore: number;
        reason: string;
        status: 'proposed' | 'approved' | 'rejected' | 'request_prepared' | 'request_sent';
        requestMessage: string | null;
        reviewNotes: string | null;
        requestPreparedAt: string | null;
        requestSentAt: string | null;
        createdAt: string;
      }[];
    }>('/admin/group-connectors'),
    configureGroupConnector: (platform: 'meta' | 'whatsapp' | 'linkedin' | 'google', data: { enabled: boolean; keywords: string[]; region?: string }) =>
      patch(`/admin/group-connectors/${platform}/config`, data),
    searchGroupConnector: (platform: 'meta' | 'whatsapp' | 'linkedin' | 'google') =>
      post<{ count: number }>(`/admin/group-connectors/${platform}/search`, {}),
    reviewGroupProposal: (id: string, decision: 'approve' | 'reject', notes?: string) =>
      post(`/admin/group-connectors/proposals/${id}/review`, { decision, notes }),
    prepareGroupRequest: (id: string, message: string) =>
      post(`/admin/group-connectors/proposals/${id}/prepare-request`, { message }),
    markGroupRequestSent: (id: string) =>
      post(`/admin/group-connectors/proposals/${id}/mark-request-sent`, {}),
    sendGroupRequest: (id: string) =>
      post(`/admin/group-connectors/proposals/${id}/send-request`, {}),
    completeCustomerRequest: (id: string) => post(`/customer-requests/${id}/complete`, {}),
    getOpenCustomerRequests: (filters: { category?: string; city?: string } = {}) => request<{ id: string; category: string; city: string; neighborhood?: string | null; description: string; requestType?: 'personal' | 'business'; organizationName?: string | null; requestedQuantity?: number | null; budgetMin?: number | null; budgetMax?: number | null; requestedDate?: string | null; fileUrls?: string[] | null; status: CustomerRequestStatus; createdAt: string; deliveredAt?: string | null; paymentStatus?: 'unpaid' | 'pending' | 'paid'; paymentMethod?: 'momo' | 'cash' | null; paymentAmount?: number | null; client?: { name?: string | null; contactPreference?: 'platform' | 'whatsapp' | 'both'; contactPhone?: string | null }; matchScore?: number; targeted?: boolean; alreadyAnswered?: boolean; awarded?: boolean; awardedToMe?: boolean; myResponse?: { price?: number; days?: number; message: string; status?: 'accepted' | 'rejected'; updatedAt?: string } | null }[]>(`/customer-requests/artisan/open?category=${encodeURIComponent(filters.category ?? '')}&city=${encodeURIComponent(filters.city ?? '')}`),
    getCustomerRequestStats: () => request<{ requestsReceived: number; responsesSent: number; openRequests: number; averageResponseMinutes: number }>('/customer-requests/artisan/stats'),
    getArtisanResponseHistory: (artisanId: string) =>
      request<{ requestsReceived: number; responsesSent: number; responseRate: number; averageResponseMinutes: number; lastResponseAt: string | null }>(`/customer-requests/artisan/${artisanId}/public-stats`),
    respondToCustomerRequest: (id: string, data: { price?: number; days?: number; message: string }) => post(`/customer-requests/${id}/respond`, data),
    updateCustomerRequestResponse: (id: string, data: { price?: number; days?: number; message?: string }) => patch(`/customer-requests/${id}/respond`, data),
    markCustomerRequestDelivered: (id: string) => post(`/customer-requests/${id}/delivered`, {}),
    payCustomerRequest: (id: string, data: { method: 'momo' | 'cash'; payerPhone?: string }) => post(`/customer-requests/${id}/pay`, data),
    confirmCustomerRequestMomo: (id: string) => post(`/customer-requests/${id}/pay/momo/confirm`, {}),
    confirmCustomerRequestCash: (id: string) => post(`/customer-requests/${id}/pay/cash/confirm`, {}),
    decideCustomerRequestResponse: (id: string, artisanId: string, decision: 'accepted' | 'rejected') => post(`/customer-requests/${id}/responses/${artisanId}/decision`, { decision }),

    getPendingServiceOrders: () => request(`/service-orders/admin/pending`),

    validateServiceOrder: (id: string) => post(`/service-orders/admin/${id}/validate`, {}),

    requestServiceOrderDetails: (id: string, feedback: string) =>
      post(`/service-orders/admin/${id}/request-details`, { feedback }),

    rejectServiceOrder: (id: string, feedback: string) =>
      post(`/service-orders/admin/${id}/reject`, { feedback }),

    getServiceOrder: (id: string) => request(`/service-orders/${id}`),

    getServiceQuote: (id: string) => request(`/service-orders/${id}/quote`),

    proposeServiceQuote: (id: string, data: { proposedPrice: number; proposedDays: number; details: string; items?: { description: string; quantity: number; unitPrice: number }[]; terms?: string }) =>
      post(`/service-orders/${id}/quote`, data),

    respondToServiceQuote: (id: string, accepted: boolean, response?: string) =>
      post(`/service-orders/${id}/quote/respond`, { accepted, response }),

    getArtisanServiceOrders: () => request(`/service-orders/artisan/mine`),

    artisanRespondToServiceOrder: (id: string, accepted: boolean, feedback?: string) =>
      post(`/service-orders/${id}/artisan/respond`, { accepted, feedback }),

    startServiceOrder: (id: string) =>
      post(`/service-orders/${id}/artisan/start`, {}),

    deliverServiceOrder: (id: string, fileUrls: string[]) =>
      post(`/service-orders/${id}/artisan/deliver`, { fileUrls }),

    respondToServiceDelivery: (id: string, accepted: boolean, feedback?: string) =>
      post(`/service-orders/${id}/client/delivery-response`, { accepted, feedback }),

    getServiceOrderPayments: (id: string) => request(`/service-orders/${id}/payments`),

    confirmServicePaymentTest: (id: string, type: 'deposit' | 'balance') =>
      post(`/service-orders/${id}/payments/${type}/confirm-test`, {}),

    downloadServiceOrderPdf: (id: string) => downloadProtectedFile(`/service-orders/${id}/pdf`, `commande-${id}.pdf`),
    downloadServiceQuotePdf: (id: string) => downloadProtectedFile(`/service-orders/${id}/quote/pdf`, `devis-${id}.pdf`),
    downloadServicePaymentPdf: (id: string, type: 'deposit' | 'balance') => downloadProtectedFile(`/service-orders/${id}/payments/${type}/pdf`, `recu-${type}-${id}.pdf`),
    downloadServiceAttachment: (path: string, filename: string) => downloadProtectedFile(path, filename),
    downloadAdminReportPdf: () => downloadProtectedFile('/admin/report.pdf', 'rapport-admin.pdf'),

    createServiceReview: (data: { orderId: string; rating: number; comment?: string }) =>
      post(`/service-reviews`, data),

    getMyServiceReview: (orderId: string) => request(`/service-reviews/order/${orderId}`),

    serviceReviews: (serviceId: string) => request<Paginated<ServiceReview>>(`/service-reviews/service/${serviceId}`),

    getArtisanServiceReviews: (artisanId: string) => request<Paginated<ServiceReview>>(`/service-reviews/recipient/${artisanId}`),

    getArtisanServiceRating: (artisanId: string) => request(`/service-reviews/recipient-rating/${artisanId}`),
  };
