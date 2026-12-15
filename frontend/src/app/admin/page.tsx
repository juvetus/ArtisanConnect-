'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { formatXAF } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';
import { Pagination } from '@/components/Pagination';
import { ModerationAdmin } from '@/components/ModerationAdmin';
import { AnalyticsFunnel } from '@/components/AnalyticsFunnel';
import { AiTextSuggestion } from '@/components/AiTextSuggestion';
import { parseFormalizationDocumentUrls } from '@/lib/formalization';
import type { AdminStats, AdminSubscription, ArtisanFormalization, Listing, Order, PartnershipRequest, Role, Service, Shop, User } from '@/lib/types';

interface ServiceDashboardStats {
  stats: {
    pendingValidationCount: number;
    validationRequestedCount: number;
    approvedCount: number;
    rejectedCount: number;
    avgValidationTimeHours: number;
  };
}

const ADMIN_CREATABLE_ROLES: { value: Role; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Éditeur' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'client', label: 'Client' },
  { value: 'artisan', label: 'Artisan / vendeur' },
  { value: 'institution', label: 'Institution' },
];

type AdminUserKind = Role | 'cooperative';

const ADMIN_USER_KIND_OPTIONS: { value: AdminUserKind; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Éditeur' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'client', label: 'Client' },
  { value: 'artisan', label: 'Artisan / vendeur' },
  { value: 'cooperative', label: 'Coopérative / GIC' },
  { value: 'institution', label: 'Institution' },
];

const ARTISAN_PROFILE_TYPES = [
  { value: 'female', label: 'Femme artisane' },
  { value: 'cooperative', label: 'Coopérative / GIC' },
  { value: 'male', label: 'Homme artisan' },
  { value: 'other', label: 'Autre' },
] as const;

function roleLabel(role: Role) {
  return ADMIN_CREATABLE_ROLES.find((item) => item.value === role)?.label ?? role;
}

export default function AdminPage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  const english = language === 'en';
  const router = useRouter();
  const [view, setView] = useState<'overview' | 'users' | 'listings' | 'shops' | 'formalizations' | 'partnerships' | 'orders' | 'subscriptions' | 'moderation' | 'analytics'>('overview');
  const [actionError, setActionError] = useState('');
  const [usersPage, setUsersPage] = useState(0);
  const [listingsPage, setListingsPage] = useState(0);
  const [shopsPage, setShopsPage] = useState(0);
  const [recentOrdersPage, setRecentOrdersPage] = useState(0);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<Role | 'all'>('all');
  const [userGenderFilter, setUserGenderFilter] = useState<'all' | 'female' | 'male' | 'cooperative' | 'other'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'viewer' as Role,
    kind: 'viewer' as AdminUserKind,
    gender: 'cooperative' as 'female' | 'male' | 'cooperative' | 'other',
  });
  const [formalizationToReject, setFormalizationToReject] = useState<ArtisanFormalization | null>(null);
  const [formalizationRejectionDraft, setFormalizationRejectionDraft] = useState('');
  const PAGE_SIZE = 10;

  const { data, isLoading, mutate } = useSWR(
    user && ['admin', 'editor', 'viewer'].includes(user.role) ? ['admin-console', user.id] : null,
    async () => {
      const [overview, users, listings, shops, formalizations, partnershipRequests, adminOrders, adminSubscriptions, adminPromotionCodes, serviceDashboard] = await Promise.all([
        api.adminOverview(),
        user?.role === 'admin' ? api.adminUsers() : Promise.resolve([] as User[]),
        api.adminListings(),
        api.adminShops(),
        user?.role !== 'viewer' ? api.adminFormalizations() : Promise.resolve([] as ArtisanFormalization[]),
        user?.role !== 'viewer' ? api.adminPartnershipRequests() : Promise.resolve([] as PartnershipRequest[]),
        api.adminOrders(),
        api.adminSubscriptions(),
        user?.role === 'admin' ? api.adminPromotionCodes() : Promise.resolve([]),
        api.getServiceDashboardStats(),
      ]);
      return { overview, users, listings, shops, formalizations, partnershipRequests, adminOrders, adminSubscriptions, adminPromotionCodes, serviceDashboard: serviceDashboard as ServiceDashboardStats };
    },
  );

  useEffect(() => {
    if (ready && (!user || !['admin', 'editor', 'viewer'].includes(user.role))) router.replace('/');
  }, [ready, user, router]);

  if (!ready || !user || !['admin', 'editor', 'viewer'].includes(user.role) || isLoading || !data) {
    return <p className="text-stone-600">Chargement de l&apos;administration…</p>;
  }

  const { stats, recentOrders } = data.overview;
  const normalizedUserSearch = userSearch.trim().toLowerCase();
  const filteredUsers = data.users.filter((member) => {
    const matchesSearch = normalizedUserSearch
      ? [
      member.name,
      member.email,
      roleLabel(member.role),
      member.role,
      member.gender === 'female' ? 'femme artisane' : undefined,
      member.gender === 'cooperative' ? 'coopérative gic cooperative' : undefined,
      member.gender,
      member.isActive === false ? 'désactivé desactive inactive' : 'actif active',
    ].filter(Boolean).join(' ').toLowerCase().includes(normalizedUserSearch)
      : true;
    const matchesRole = userRoleFilter === 'all' || member.role === userRoleFilter;
    const matchesGender = userGenderFilter === 'all' || member.gender === userGenderFilter;
    const matchesStatus = userStatusFilter === 'all' || (userStatusFilter === 'active' ? member.isActive !== false : member.isActive === false);

    return matchesSearch && matchesRole && matchesGender && matchesStatus;
  });
  const hasUserFilters = Boolean(normalizedUserSearch || userRoleFilter !== 'all' || userGenderFilter !== 'all' || userStatusFilter !== 'all');

  const moderateListing = async (listing: Listing) => {
    await api.adminSetListingStatus(listing.id, listing.status === 'active' ? 'inactive' : 'active');
    await mutate();
  };

  const changeRole = async (member: User, role: Role) => {
    await api.adminSetUserRole(member.id, role);
    await mutate();
  };

  const createUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAdminAction(async () => {
      await api.adminCreateUser({
        name: newUser.name,
        email: newUser.email,
        password: newUser.password,
        role: newUser.kind === 'cooperative' ? 'artisan' : newUser.role,
        gender: newUser.kind === 'cooperative' ? 'cooperative' : newUser.role === 'artisan' ? newUser.gender : undefined,
      });
      setNewUser({ name: '', email: '', password: '', role: 'viewer', kind: 'viewer', gender: 'cooperative' });
      setUsersPage(0);
      setView('users');
    });
  };

  const runAdminAction = async (action: () => Promise<unknown>) => {
    try {
      setActionError('');
      await action();
      await mutate();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Action impossible');
    }
  };

  const reviewFormalization = async (record: ArtisanFormalization, status: ArtisanFormalization['status']) => {
    if (status === 'rejected') {
      setFormalizationToReject(record);
      setFormalizationRejectionDraft('');
      return;
    }
    await runAdminAction(() => api.adminReviewFormalization(record.id, status));
  };

  const confirmFormalizationRejection = async () => {
    if (!formalizationToReject || !formalizationRejectionDraft.trim()) return;
    await runAdminAction(async () => {
      await api.adminReviewFormalization(formalizationToReject.id, 'rejected', formalizationRejectionDraft.trim());
      setFormalizationToReject(null);
      setFormalizationRejectionDraft('');
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-amber-700">{english ? 'Operations' : 'Pilotage'}</p>
          <h1 className="text-3xl font-semibold">{english ? 'Administration' : 'Administration'}</h1>
          <p className="mt-1 text-stone-600">{english ? 'Operational view of the Cameroonian marketplace.' : 'Vue opérationnelle de la marketplace camerounaise.'}</p>
        </div>
        {view === 'overview' && <button onClick={() => void api.downloadAdminReportPdf()} className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">{english ? 'Export PDF report' : 'Exporter le rapport PDF'}</button>}
        <div className="flex rounded-lg border border-stone-200 bg-white p-1 text-sm">
          {[
            ['overview', english ? 'Summary' : 'Synthèse'],
            ...(user.role !== 'viewer' ? [['shops', english ? 'Shops' : 'Boutiques']] : []),
            ...(user.role !== 'viewer' ? [['formalizations', english ? 'Formalization' : 'Formalisations']] : []),
            ...(user.role !== 'viewer' ? [['partnerships', english ? 'Partnership requests' : 'Demandes de partenariat']] : []),
            ...(user.role === 'admin' ? [['service-validation', english ? 'Validate services' : 'Valider services']] : []),
            ...(user.role === 'admin' ? [['users', english ? 'Users' : 'Utilisateurs']] : []),
            ...(user.role !== 'viewer' ? [['listings', english ? 'Listings' : 'Annonces']] : []),
            ...(user.role === 'admin' ? [['moderation', english ? 'Moderation' : 'Modération']] : []),
            ...(user.role === 'admin' ? [['analytics', 'Analytics']] : []),
            ...(user.role === 'admin' ? [['subscriptions', english ? 'Subscriptions' : 'Abonnements']] : []),
            ['orders', english ? 'Orders' : 'Commandes'],
          ].map(([value, label]) => (
            value === 'service-validation' ? (
              <Link key={value} href="/admin/services" className="rounded-md px-3 py-2 text-stone-600 hover:bg-stone-100">
                {label}
              </Link>
            ) : (
              <button
                key={value}
                onClick={() => setView(value as typeof view)}
                className={`rounded-md px-3 py-2 ${
                  view === value ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {label}
              </button>
            )
          ))}
        </div>
      </div>

      {view === 'overview' && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [english ? 'Users' : 'Utilisateurs', stats.users, english ? `${stats.artisans} artisans · ${stats.clients} clients` : `${stats.artisans} artisans · ${stats.clients} clients`],
            [english ? 'Active listings' : 'Annonces actives', stats.listings, english ? 'Visible products and services' : 'Produits et services visibles'],
            [english ? 'Orders' : 'Commandes', stats.orders, english ? `${stats.pendingPayments} payment(s) pending` : `${stats.pendingPayments} paiement(s) en attente`],
            [english ? 'Completed volume' : 'Volume terminé', formatXAF(stats.revenue), `${english ? 'Recorded commissions' : 'Commissions comptabilisées'} : ${formatXAF(stats.platformFees)}${stats.servicePlatformFees ? ` · ${english ? 'Services' : 'Services'} : ${formatXAF(stats.servicePlatformFees)}` : ''}`],
          ].map(([label, value, detail]) => (
            <div key={label} className="rounded-lg border border-stone-200 bg-white p-5">
              <p className="text-sm text-stone-600">{label}</p>
              <p className="mt-2 text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-stone-500">{detail}</p>
            </div>
          ))}
        </section>
      )}

      {view === 'overview' && stats.formalizationStatuses && (
        <section className="rounded-lg border border-stone-200 bg-white p-5">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">{english ? 'Artisan formalization' : 'Formalisation des artisans'}</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Registered artisans: ' : 'Artisans recensés : '}<strong>{stats.artisans.toLocaleString(english ? 'en-US' : 'fr-FR')}</strong></p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {([
              ['informal', english ? 'Informal' : 'Informels'],
              ['inProgress', english ? 'In progress' : 'En cours de formalisation'],
              ['formalized', english ? 'Formalized' : 'Formalisés'],
              ['certified', english ? 'Certified' : 'Certifiés'],
              ['unclassified', english ? 'Not provided' : 'Non renseignés'],
            ] as const).map(([key, label]) => {
              const count = stats.formalizationStatuses![key];
              const percentage = stats.artisans ? Math.round((count / stats.artisans) * 100) : 0;
              return (
                <div key={key} className="rounded-md border border-stone-100 bg-stone-50 p-4">
                  <p className="text-sm text-stone-600">{label}</p>
                  <p className="mt-1 text-2xl font-semibold text-stone-900">{count.toLocaleString(english ? 'en-US' : 'fr-FR')}</p>
                  <p className="text-xs text-stone-500">{percentage}% {english ? 'of artisans' : 'des artisans'}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === 'overview' && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [english ? 'Women artisans' : 'Femmes Artisanes', `${stats.womenArtisans ?? 0} (${stats.womenPercentage ?? 0}%)`, english ? 'Women entrepreneurship (BuyFromWomen)' : 'Entrepreneuriat féminin (BuyFromWomen)'],
            [english ? 'Cooperatives & GICs' : 'Coopératives & GIC', `${stats.cooperativeArtisans ?? 0} (${stats.cooperativePercentage ?? 0}%)`, english ? 'Collective groups and structures' : 'Groupements et structures collectives'],
            [english ? 'Partner institutions' : 'Institutions partenaires', stats.institutions ?? 0, english ? 'Institutional actors' : 'Acteurs institutionnels'],
            [english ? 'Programs & applications' : 'Dispositifs & Candidatures', `${stats.programs ?? 0} prog. · ${stats.resources ?? 0} res.`, `${stats.programApplications ?? 0} ${english ? 'application(s) recorded' : 'candidature(s) enregistrée(s)'}`],
          ].map(([label, value, detail]) => (
            <div key={label} className="rounded-lg border border-stone-200 bg-white p-5">
              <p className="text-sm text-stone-600">{label}</p>
              <p className="mt-2 text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-stone-500">{detail}</p>
            </div>
          ))}
        </section>
      )}

      {view === 'overview' && (
        <section className="rounded-lg border border-amber-200 bg-amber-50/60 p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">{english ? 'Seller pilot indicators' : 'Indicateurs du pilote vendeur'}</h2>
              <p className="mt-1 text-sm text-stone-600">{english ? 'Cumulative data from active shops.' : 'Données cumulées des boutiques actives.'}</p>
            </div>
            <span className="text-xs font-medium uppercase tracking-wide text-amber-800">{english ? 'Admin team view' : 'Lecture équipe admin'}</span>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              [english ? 'Active shops' : 'Boutiques actives', stats.activeShops ?? 0],
              [english ? 'Shop views' : 'Vues boutique', stats.shopViews ?? 0],
              [english ? 'WhatsApp contacts' : 'Contacts WhatsApp', stats.whatsappContacts ?? 0],
              [english ? 'Shares' : 'Partages', stats.shopShares ?? 0],
              [english ? 'Successful sales' : 'Ventes réussies', stats.successfulSales ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-amber-100 bg-white p-4">
                <p className="text-sm text-stone-600">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-stone-900">{value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {actionError && <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

      {view === 'shops' && (
        <ShopsAdmin
          shops={data.shops}
          page={shopsPage}
          pageSize={PAGE_SIZE}
          onPageChange={setShopsPage}
          canDelete={user.role === 'admin'}
          onReview={async (id, approve, reason) => { await api.adminReviewShop(id, approve, reason); await mutate(); }}
          onAction={runAdminAction}
        />
      )}

      {view === 'formalizations' && (
        <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
          <div>
            <h2 className="text-xl font-semibold text-stone-900">{english ? 'Formalization files' : 'Dossiers de formalisation'} ({data.formalizations.length})</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Review information and documents submitted by pilot artisans.' : 'Vérifiez les informations et justificatifs transmis par les artisans du pilote.'}</p>
          </div>
          {!data.formalizations.length ? <p className="rounded-md bg-stone-50 p-4 text-sm text-stone-600">{english ? 'No formalization file received yet.' : 'Aucun dossier reçu pour le moment.'}</p> : (
            <div className="space-y-4">
              {data.formalizations.map((record) => {
                const documentUrls = parseFormalizationDocumentUrls(record.documentsUrl);
                const profile: User & { shops?: Shop[]; services?: Service[] } = record.artisanProfile ?? record.artisan;
                const profileLocation = [profile?.city, profile?.district, profile?.neighborhood, profile?.location].filter(Boolean).join(' · ');
                return (
                  <article key={record.id} className="rounded-md border border-stone-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-stone-900">{record.businessName}</h3>
                        <p className="mt-1 text-sm text-stone-600">{english ? 'Artisan' : 'Artisan'} : {profile?.name ?? 'Artisan'} · {profile?.email}</p>
                        <p className="mt-1 text-sm text-stone-600">{english ? 'Registration' : 'Enregistrement'} : {record.registrationNumber || (english ? 'Not provided' : 'Non renseigné')} · {english ? 'Tax ID' : 'Identifiant fiscal'} : {record.taxId || (english ? 'Not provided' : 'Non renseigné')}</p>
                        <span className="mt-2 inline-block rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">{english ? ({ draft: 'Draft', submitted: 'Submitted', in_review: 'Under review', approved: 'Approved', rejected: 'Rejected' }[record.status] ?? record.status) : record.status}</span>
                      </div>
                      <details className="mt-4 rounded-md border border-stone-200 bg-stone-50 p-4">
                        <summary className="cursor-pointer font-medium text-stone-900">{english ? 'Complete artisan profile' : 'Profil complet de l’artisan'}</summary>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2 text-sm text-stone-700">
                            <p><strong>{english ? 'Name' : 'Nom'} :</strong> {profile?.name || (english ? 'Not provided' : 'Non renseigné')}</p>
                            <p><strong>E-mail :</strong> {profile?.email || (english ? 'Not provided' : 'Non renseigné')}</p>
                            <p><strong>{english ? 'Phone' : 'Téléphone'} :</strong> {profile?.phone || (english ? 'Not provided' : 'Non renseigné')}</p>
                            <p><strong>WhatsApp :</strong> {profile?.whatsappPhone || (english ? 'Not provided' : 'Non renseigné')}</p>
                            <p><strong>{english ? 'Location' : 'Localisation'} :</strong> {profileLocation || (english ? 'Not provided' : 'Non renseignée')}</p>
                            <p><strong>{english ? 'Gender' : 'Genre'} :</strong> {profile?.gender || (english ? 'Not provided' : 'Non renseigné')}</p>
                            <p><strong>{english ? 'Email verified' : 'E-mail vérifié'} :</strong> {profile?.verifiedEmail ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                          </div>
                          <div className="space-y-2 text-sm text-stone-700">
                            <p><strong>RCCM :</strong> {profile?.hasRccm === null || profile?.hasRccm === undefined ? (english ? 'Not provided' : 'Non renseigné') : profile.hasRccm ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                            <p><strong>NIU :</strong> {profile?.hasNiu === null || profile?.hasNiu === undefined ? (english ? 'Not provided' : 'Non renseigné') : profile.hasNiu ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                            <p><strong>{english ? 'Professional artisan card' : 'Carte professionnelle d’artisan'} :</strong> {profile?.hasProfessionalArtisanCard === null || profile?.hasProfessionalArtisanCard === undefined ? (english ? 'Not provided' : 'Non renseigné') : profile.hasProfessionalArtisanCard ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                            <p><strong>{english ? 'Professional account' : 'Compte professionnel'} :</strong> {profile?.hasProfessionalAccount === null || profile?.hasProfessionalAccount === undefined ? (english ? 'Not provided' : 'Non renseigné') : profile.hasProfessionalAccount ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                            <p><strong>{english ? 'Fixed workshop' : 'Atelier fixe'} :</strong> {profile?.hasFixedWorkshop === null || profile?.hasFixedWorkshop === undefined ? (english ? 'Not provided' : 'Non renseigné') : profile.hasFixedWorkshop ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
                          </div>
                        </div>
                        {profile?.bio ? <p className="mt-4 whitespace-pre-wrap text-sm text-stone-700"><strong>{english ? 'Biography' : 'Présentation'} :</strong> {profile.bio}</p> : null}
                        {profile?.shops?.length ? (
                          <div className="mt-4">
                            <h4 className="text-sm font-semibold text-stone-900">{english ? 'Shops' : 'Boutiques'} ({profile.shops.length})</h4>
                            <ul className="mt-2 space-y-2 text-sm text-stone-700">
                              {profile.shops.map((shop) => <li key={shop.id} className="rounded-md bg-white p-3"><strong>{shop.name}</strong> · {shop.category || (english ? 'Category not provided' : 'Catégorie non renseignée')} · {shop.city || (english ? 'City not provided' : 'Ville non renseignée')} · {shop.status} · {shop.kycDocuments?.length ?? 0} {english ? 'KYC document(s)' : 'pièce(s) KYC'}</li>)}
                            </ul>
                          </div>
                        ) : <p className="mt-4 text-sm text-stone-500">{english ? 'No shop linked.' : 'Aucune boutique associée.'}</p>}
                        {profile?.services?.length ? (
                          <div className="mt-4">
                            <h4 className="text-sm font-semibold text-stone-900">{english ? 'Services' : 'Services'} ({profile.services.length})</h4>
                            <ul className="mt-2 space-y-2 text-sm text-stone-700">
                              {profile.services.map((service) => <li key={service.id} className="rounded-md bg-white p-3"><strong>{service.title}</strong> · {service.category} · {service.status} · {service.priceMin ?? service.price ?? (english ? 'Price not provided' : 'Prix non renseigné')} FCFA</li>)}
                            </ul>
                          </div>
                        ) : <p className="mt-4 text-sm text-stone-500">{english ? 'No service linked.' : 'Aucun service associé.'}</p>}
                      </details>
                      <div className="flex flex-wrap gap-2">
                        {record.status !== 'approved' && <button type="button" onClick={() => void reviewFormalization(record, 'approved')} className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">{english ? 'Approve' : 'Approuver'}</button>}
                        {record.status !== 'in_review' && record.status !== 'approved' && <button type="button" onClick={() => void reviewFormalization(record, 'in_review')} className="rounded-md border border-amber-300 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50">{english ? 'Under review' : 'En examen'}</button>}
                        {record.status !== 'rejected' && record.status !== 'approved' && <button type="button" onClick={() => void reviewFormalization(record, 'rejected')} className="rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">{english ? 'Reject / request correction' : 'Rejeter / correction'}</button>}
                      </div>
                    </div>
                    {documentUrls.length ? <div className="mt-3 flex flex-wrap gap-2">{documentUrls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-amber-800 underline">{english ? 'Document' : 'Justificatif'} {index + 1}</a>)}</div> : <p className="mt-3 text-sm text-stone-500">{english ? 'No supporting document attached.' : 'Aucun justificatif joint.'}</p>}
                    {record.institutionNotes ? <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">{english ? 'Feedback' : 'Retour'} : {record.institutionNotes}</p> : null}
                    {formalizationToReject?.id === record.id ? (
                      <div className="mt-4 space-y-3 rounded-md border border-red-200 bg-red-50/40 p-4">
                        <label htmlFor={`formalization-rejection-${record.id}`} className="block text-sm font-medium text-stone-800">{english ? 'Reason or correction requested' : 'Motif ou correction demandée'}</label>
                        <textarea id={`formalization-rejection-${record.id}`} value={formalizationRejectionDraft} onChange={(event) => setFormalizationRejectionDraft(event.target.value)} rows={3} className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
                        <AiTextSuggestion task="reponse_admin" input={formalizationRejectionDraft} context={`Rédiger un motif ou une correction à demander pour le dossier de formalisation de ${record.artisan?.name ?? 'l’artisan'}. Activité: ${record.businessName}. Numéro d’enregistrement fourni: ${record.registrationNumber || 'non fourni'}. Identifiant fiscal fourni: ${record.taxId || 'non fourni'}. Le texte doit demander uniquement des informations manquantes ou incohérentes, sans inventer de règle ni d’exigence administrative.`} onApply={setFormalizationRejectionDraft} />
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={!formalizationRejectionDraft.trim()} onClick={() => void confirmFormalizationRejection()} className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{english ? 'Confirm rejection' : 'Confirmer le refus'}</button>
                          <button type="button" onClick={() => setFormalizationToReject(null)} className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700">{english ? 'Cancel' : 'Annuler'}</button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {view === 'partnerships' && (
            <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
              <div>
                <h2 className="text-xl font-semibold text-stone-900">{english ? 'Partnership requests' : 'Demandes de partenariat'} ({data.partnershipRequests.length})</h2>
                <p className="mt-1 text-sm text-stone-600">{english ? 'Review institutions requesting a partnership with ArtisanConnect.' : 'Examiner les institutions demandant un partenariat avec ArtisanConnect.'}</p>
              </div>
              {!data.partnershipRequests.length ? <p className="rounded-md bg-stone-50 p-4 text-sm text-stone-600">{english ? 'No partnership request yet.' : 'Aucune demande de partenariat pour le moment.'}</p> : data.partnershipRequests.map((request) => (
                <article key={request.id} className="space-y-3 rounded-md border border-stone-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-stone-900">{request.organizationName}</h3>
                      <p className="text-sm text-stone-600">{request.contactName} · {request.email}{request.phone ? ` · ${request.phone}` : ''}</p>
                      <p className="text-sm text-stone-600">{[request.city, request.district].filter(Boolean).join(' · ') || (english ? 'Location not provided' : 'Localisation non renseignée')}</p>
                    </div>
                    <span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{request.status}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-stone-700">{request.message}</p>
                  {request.adminNotes ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{english ? 'Admin notes' : 'Notes administratives'} : {request.adminNotes}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    {request.status !== 'in_review' && <button type="button" onClick={() => void runAdminAction(() => api.adminReviewPartnershipRequest(request.id, 'in_review'))} className="rounded-md border border-amber-300 px-3 py-2 text-sm text-amber-800">{english ? 'Mark under review' : 'Mettre en examen'}</button>}
                    {request.status !== 'approved' && <button type="button" onClick={() => void runAdminAction(() => api.adminReviewPartnershipRequest(request.id, 'approved'))} className="rounded-md bg-green-700 px-3 py-2 text-sm text-white">{english ? 'Approve request' : 'Approuver la demande'}</button>}
                    {request.status !== 'rejected' && <button type="button" onClick={() => void runAdminAction(() => api.adminReviewPartnershipRequest(request.id, 'rejected'))} className="rounded-md border border-red-200 px-3 py-2 text-sm text-red-700">{english ? 'Reject request' : 'Rejeter la demande'}</button>}
                  </div>
                </article>
              ))}
            </section>
          )}

      {view === 'moderation' && <ModerationAdmin />}

      {view === 'analytics' && <AnalyticsFunnel />}

      {view === 'subscriptions' && <AdminSubscriptions subscriptions={data.adminSubscriptions} promotionCodes={data.adminPromotionCodes} onAction={runAdminAction} />}

      {view === 'orders' && (
        <AdminOrders
          orders={data.adminOrders}
          canManage={user.role === 'admin'}
          onCancel={(id) => runAdminAction(async () => { await api.adminCancelOrder(id); })}
          onRefund={(id) => runAdminAction(async () => { await api.adminRefundOrder(id); })}
        />
      )}

      {view === 'overview' && (
        <section className="rounded-lg border border-stone-200 bg-white p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">Synthèse de l’activité</h2>
              <p className="mt-1 text-sm text-stone-600">Comparaison des principaux volumes de la plateforme.</p>
            </div>
            <span className="text-xs text-stone-500">Données actuelles</span>
          </div>
          <AdminColumnChart
            values={[
              { label: 'Utilisateurs', value: stats.users, color: 'bg-stone-700' },
              { label: 'Annonces', value: stats.listings, color: 'bg-amber-600' },
              { label: 'Commandes', value: stats.orders, color: 'bg-blue-600' },
              { label: 'Services approuvés', value: data.serviceDashboard.stats.approvedCount, color: 'bg-green-600' },
              { label: 'En attente', value: data.serviceDashboard.stats.pendingValidationCount, color: 'bg-orange-500' },
            ]}
          />
        </section>
      )}

      {view === 'overview' && (
        <section className="grid gap-6 lg:grid-cols-2">
          <AdminUsersPieChart stats={stats} />
          <AdminListingsBarChart listings={data.listings} />
        </section>
      )}

      {view === 'overview' && (
        <RecentOrders
          orders={recentOrders}
          page={recentOrdersPage}
          pageSize={5}
          onPageChange={setRecentOrdersPage}
        />
      )}

      {view === 'users' && (
        <div className="space-y-4">
          <section className="rounded-lg border border-stone-200 bg-white p-5">
            <h2 className="font-semibold">{english ? 'Add a user' : 'Ajouter un utilisateur'}</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Administrators only. The initial password must be shared through a secure channel.' : 'Réservé aux administrateurs. Le mot de passe initial doit être transmis par un canal sûr.'}</p>
            <form onSubmit={createUser} className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_180px_180px_auto]">
              <input
                required
                value={newUser.name}
                onChange={(event) => setNewUser((current) => ({ ...current, name: event.target.value }))}
                placeholder={english ? 'Name' : 'Nom'}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
              />
              <input
                required
                type="email"
                value={newUser.email}
                onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))}
                placeholder="email@exemple.cm"
                className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
              />
              <input
                required
                type="password"
                minLength={8}
                value={newUser.password}
                onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))}
                placeholder={english ? 'Password' : 'Mot de passe'}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
              />
              <select
                value={newUser.kind}
                onChange={(event) => {
                  const kind = event.target.value as AdminUserKind;
                  setNewUser((current) => ({
                    ...current,
                    kind,
                    role: kind === 'cooperative' ? 'artisan' : kind,
                    gender: kind === 'cooperative' ? 'cooperative' : current.gender,
                  }));
                }}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
              >
                {ADMIN_USER_KIND_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
              {newUser.kind === 'artisan' && (
                <select
                  value={newUser.gender}
                  onChange={(event) => setNewUser((current) => ({ ...current, gender: event.target.value as typeof newUser.gender }))}
                  className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600 md:col-span-4"
                  aria-label={english ? 'Artisan profile' : 'Profil artisan'}
                >
                  {ARTISAN_PROFILE_TYPES.map((profile) => <option key={profile.value} value={profile.value}>{profile.label}</option>)}
                </select>
              )}
              <button className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800">
                {english ? 'Add' : 'Ajouter'}
              </button>
            </form>
          </section>

          <section className="overflow-hidden rounded-lg border border-stone-200 bg-white">
            <div className="border-b border-stone-200 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{english ? 'Users' : 'Utilisateurs'} ({filteredUsers.length}/{data.users.length})</h2>
                  <p className="mt-1 text-sm text-stone-600">{english ? 'Passwords are never exposed.' : 'Les mots de passe ne sont jamais exposés.'}</p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_180px_180px_160px_auto]">
                <label className="text-sm font-medium text-stone-700">
                  {english ? 'Search' : 'Recherche'}
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(event) => { setUserSearch(event.target.value); setUsersPage(0); }}
                    placeholder={english ? 'Name or email' : 'Nom ou e-mail'}
                    className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  />
                </label>
                <label className="text-sm font-medium text-stone-700">
                  {english ? 'Role' : 'Rôle'}
                  <select
                    value={userRoleFilter}
                    onChange={(event) => { setUserRoleFilter(event.target.value as Role | 'all'); setUsersPage(0); }}
                    className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  >
                    <option value="all">{english ? 'All' : 'Tous'}</option>
                    {ADMIN_CREATABLE_ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-stone-700">
                  {english ? 'Profile' : 'Profil'}
                  <select
                    value={userGenderFilter}
                    onChange={(event) => { setUserGenderFilter(event.target.value as typeof userGenderFilter); setUsersPage(0); }}
                    className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  >
                    <option value="all">{english ? 'All' : 'Tous'}</option>
                    {ARTISAN_PROFILE_TYPES.map((profile) => <option key={profile.value} value={profile.value}>{profile.label}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-stone-700">
                  {english ? 'Status' : 'Statut'}
                  <select
                    value={userStatusFilter}
                    onChange={(event) => { setUserStatusFilter(event.target.value as typeof userStatusFilter); setUsersPage(0); }}
                    className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  >
                    <option value="all">{english ? 'All' : 'Tous'}</option>
                    <option value="active">{english ? 'Active' : 'Actifs'}</option>
                    <option value="inactive">{english ? 'Disabled' : 'Désactivés'}</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!hasUserFilters}
                  onClick={() => { setUserSearch(''); setUserRoleFilter('all'); setUserGenderFilter('all'); setUserStatusFilter('all'); setUsersPage(0); }}
                  className="self-end rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                >
                  {english ? 'Reset' : 'Réinitialiser'}
                </button>
              </div>
            </div>
            <div className="divide-y divide-stone-100">
              {filteredUsers.slice(usersPage * PAGE_SIZE, (usersPage + 1) * PAGE_SIZE).map((member) => (
                <AdminUserRow
                  key={member.id}
                  member={member}
                  english={english}
                  roleLabel={roleLabel}
                  changeRole={changeRole}
                  runAdminAction={runAdminAction}
                />
              ))}
              {filteredUsers.length === 0 && (
                <p className="p-4 text-sm text-stone-500">{english ? 'No users match this search.' : 'Aucun utilisateur ne correspond à cette recherche.'}</p>
              )}
            </div>
            {filteredUsers.length > PAGE_SIZE && (
              <div className="p-4 border-t border-stone-100">
                <Pagination
                  page={usersPage}
                  hasPrevious={usersPage > 0}
                  hasNext={(usersPage + 1) * PAGE_SIZE < filteredUsers.length}
                  onPrevious={() => setUsersPage((p) => Math.max(0, p - 1))}
                  onNext={() => setUsersPage((p) => p + 1)}
                />
              </div>
            )}
          </section>
        </div>
      )}

      {view === 'listings' && (
        <section className="overflow-hidden rounded-lg border border-stone-200 bg-white">
          <div className="border-b border-stone-200 p-5">
            <h2 className="font-semibold">{english ? 'Listing moderation' : 'Modération des annonces'} ({data.listings.length})</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Disable a listing that does not follow the rules.' : 'Désactivez une annonce qui ne respecte pas les règles.'}</p>
          </div>
          <div className="divide-y divide-stone-100">
            {data.listings.slice(listingsPage * PAGE_SIZE, (listingsPage + 1) * PAGE_SIZE).map((listing) => (
              <div
                key={listing.id}
                className={`flex flex-wrap items-center justify-between gap-3 p-4 ${
                  listing.status === 'inactive' ? 'bg-stone-100 text-stone-500 grayscale' : ''
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{listing.title}</p>
                    {listing.status === 'inactive' && (
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs text-stone-600">
                        {english ? 'Disabled' : 'Désactivée'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-stone-600">
                    {listing.seller?.name} · {formatXAF(listing.price)} · {listing.category}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => moderateListing(listing)}
                    className={`rounded-md px-3 py-2 text-sm font-medium ${
                      listing.status === 'active'
                        ? 'bg-red-50 text-red-700 hover:bg-red-100'
                        : 'bg-green-50 text-green-700 hover:bg-green-100'
                    }`}
                  >
                    {listing.status === 'active' ? (english ? 'Disable' : 'Désactiver') : (english ? 'Reactivate' : 'Réactiver')}
                  </button>
                  {user.role === 'admin' ? <button
                    onClick={() => {
                      if (confirm(english ? `Permanently delete listing “${listing.title}”?` : `Supprimer définitivement l'annonce « ${listing.title} » ?`)) void runAdminAction(() => api.adminDeleteListing(listing.id));
                    }}
                    className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                  >
                    {english ? 'Delete' : 'Supprimer'}
                  </button> : null}
                </div>
              </div>
            ))}
          </div>
          {data.listings.length > PAGE_SIZE && (
            <div className="p-4 border-t border-stone-100">
              <Pagination
                page={listingsPage}
                hasPrevious={listingsPage > 0}
                hasNext={(listingsPage + 1) * PAGE_SIZE < data.listings.length}
                onPrevious={() => setListingsPage((p) => Math.max(0, p - 1))}
                onNext={() => setListingsPage((p) => p + 1)}
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function AdminUserRow({ member, english, roleLabel, changeRole, runAdminAction }: {
  member: User;
  english: boolean;
  roleLabel: (role: Role) => string;
  changeRole: (member: User, role: Role) => Promise<void>;
  runAdminAction: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const [partnerCommission, setPartnerCommission] = useState(
    member.partnerCommissionRate === null || member.partnerCommissionRate === undefined
      ? ''
      : String(Number(member.partnerCommissionRate) * 100),
  );
  const phone = member.whatsappPhone || member.phone;
  const roleName = roleLabel(member.role);
  const emailSubject = english
    ? `ArtisanConnect follow-up — ${member.name}`
    : `Relance ArtisanConnect — ${member.name}`;
  const emailBody = english
    ? `Hello ${member.name},\n\nWe are contacting you about your ArtisanConnect ${roleName.toLowerCase()} account.\n\nPlease review your profile and update your information if needed.\n\nIf you have any question, reply to this email.\n\nBest regards,\nArtisanConnect Administration`
    : `Bonjour ${member.name},\n\nNous vous contactons concernant votre compte ArtisanConnect (${roleName.toLowerCase()}).\n\nMerci de vérifier votre profil et de mettre à jour vos informations si nécessaire.\n\nPour toute question, répondez simplement à cet e-mail.\n\nBien cordialement,\nL’équipe ArtisanConnect`;
  const whatsappMessage = english
    ? `Hello ${member.name},\n\nWe are contacting you about your ArtisanConnect ${roleName.toLowerCase()} account. Please review your profile and update your information if needed.\n\nArtisanConnect Administration`
    : `Bonjour ${member.name},\n\nNous vous contactons concernant votre compte ArtisanConnect (${roleName.toLowerCase()}). Merci de vérifier votre profil et de mettre à jour vos informations si nécessaire.\n\nL’équipe ArtisanConnect`;
  const whatsappHref = phone
    ? `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(whatsappMessage)}`
    : null;
  const sendPasswordReset = async () => {
    if (!confirm(english
      ? `Send a secure password change link to ${member.email}?`
      : `Envoyer un lien sécurisé de changement de mot de passe à ${member.email} ?`)) return;
    await runAdminAction(() => api.adminSendPasswordReset(member.id));
  };
  const location = [member.city, member.district, member.neighborhood, member.location].filter(Boolean).join(' · ');
  const createdAt = member.createdAt ? new Date(member.createdAt).toLocaleString(english ? 'en-GB' : 'fr-FR') : null;
  const updatedAt = member.updatedAt ? new Date(member.updatedAt).toLocaleString(english ? 'en-GB' : 'fr-FR') : null;
  const formalization = [
    ['RCCM', member.hasRccm],
    ['NIU', member.hasNiu],
    [english ? 'Professional artisan card' : 'Carte professionnelle', member.hasProfessionalArtisanCard],
    [english ? 'Professional account' : 'Compte professionnel', member.hasProfessionalAccount],
    [english ? 'Fixed workshop' : 'Atelier fixe', member.hasFixedWorkshop],
  ] as const;

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{member.name}</p>
          <p className="text-sm text-stone-600">{member.email}</p>
          {phone ? <p className="mt-1 text-sm text-stone-600">{english ? 'Phone' : 'Téléphone'} : {phone}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{roleLabel(member.role)}</span>
          {member.gender && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-700 capitalize">
              {member.gender === 'female' ? 'Femme' : member.gender === 'cooperative' ? 'Coopérative' : member.gender}
            </span>
          )}
          {member.isActive === false && <span className="rounded-full bg-red-100 px-3 py-1 text-xs text-red-700">{english ? 'Disabled' : 'Désactivé'}</span>}
          {member.role !== 'admin' && (
            <>
              <select
                value={member.role}
                onChange={(event) => void runAdminAction(() => changeRole(member, event.target.value as Role))}
                className="rounded-md border border-stone-200 px-2 py-1 text-sm"
              >
                {ADMIN_CREATABLE_ROLES.filter((role) => role.value !== 'admin').map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
              <button onClick={() => void runAdminAction(() => api.adminSetUserStatus(member.id, member.isActive === false))} className="text-sm text-orange-700 underline">
                {member.isActive === false ? (english ? 'Reactivate' : 'Réactiver') : (english ? 'Disable' : 'Désactiver')}
              </button>
              <button onClick={() => { if (confirm(`Supprimer définitivement ${member.name} ?`)) void runAdminAction(() => api.adminDeleteUser(member.id)); }} className="text-sm text-red-700 underline">
                {english ? 'Delete' : 'Supprimer'}
              </button>
            </>
          )}
        </div>
      </div>
      <details className="mt-3 rounded-md border border-stone-200 bg-stone-50 p-3">
        <summary className="cursor-pointer text-sm font-medium text-amber-800">{english ? 'View complete profile and contact options' : 'Voir le profil complet et les options de relance'}</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 text-sm text-stone-700">
            <p><strong>{english ? 'Email' : 'E-mail'} :</strong> {member.email}</p>
            <p><strong>{english ? 'Phone' : 'Téléphone'} :</strong> {member.phone || (english ? 'Not provided' : 'Non renseigné')}</p>
            <p><strong>WhatsApp :</strong> {member.whatsappPhone || (english ? 'Not provided' : 'Non renseigné')}</p>
            <p><strong>{english ? 'Location' : 'Localisation'} :</strong> {location || (english ? 'Not provided' : 'Non renseignée')}</p>
            <p><strong>{english ? 'Profile' : 'Profil'} :</strong> {member.gender || (english ? 'Not provided' : 'Non renseigné')}</p>
            <p><strong>{english ? 'Email verified' : 'E-mail vérifié'} :</strong> {member.verifiedEmail ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
            <p><strong>{english ? 'Phone verified' : 'Téléphone vérifié'} :</strong> {member.verifiedPhone ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
          </div>
          <div className="space-y-2 text-sm text-stone-700">
            <p><strong>{english ? 'Account created' : 'Compte créé'} :</strong> {createdAt || (english ? 'Not available' : 'Non disponible')}</p>
            <p><strong>{english ? 'Last profile update' : 'Dernière mise à jour'} :</strong> {updatedAt || (english ? 'Not available' : 'Non disponible')}</p>
            <p><strong>{english ? 'Status' : 'Statut'} :</strong> {member.isActive === false ? (english ? 'Disabled' : 'Désactivé') : (english ? 'Active' : 'Actif')}</p>
            {member.bio ? <p className="whitespace-pre-wrap"><strong>{english ? 'Biography' : 'Présentation'} :</strong> {member.bio}</p> : null}
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {formalization.map(([label, value]) => (
            <p key={label}><strong>{label} :</strong> {value === null || value === undefined ? (english ? 'Not provided' : 'Non renseigné') : value ? (english ? 'Yes' : 'Oui') : (english ? 'No' : 'Non')}</p>
          ))}
        </div>
        {member.role === 'institution' ? (
          <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-4">
            <label htmlFor={`partner-commission-${member.id}`} className="block text-sm font-medium text-amber-900">
              {english ? 'Partner commission rate (%)' : 'Taux de commission partenaire (%)'}
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                id={`partner-commission-${member.id}`}
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={partnerCommission}
                onChange={(event) => setPartnerCommission(event.target.value)}
                placeholder={english ? 'No commission' : 'Aucune commission'}
                className="w-36 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void runAdminAction(async () => {
                  const normalized = partnerCommission.trim() ? Number(partnerCommission) / 100 : null;
                  await api.adminSetPartnerCommission(member.id, normalized);
                })}
                className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800"
              >
                {english ? 'Save commission' : 'Enregistrer le taux'}
              </button>
              <p className="text-xs text-stone-600">{english ? 'Leave empty for institutions that receive no commission.' : 'Laissez vide pour les institutions qui ne reçoivent aucune commission.'}</p>
            </div>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => void sendPasswordReset()} className="rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800">{english ? 'Send password change link' : 'Envoyer le lien de changement de mot de passe'}</button>
          <a href={`mailto:${member.email}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`} className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800">{english ? 'Relaunch by email' : 'Relancer par e-mail'}</a>
          {whatsappHref ? <a href={whatsappHref} target="_blank" rel="noreferrer" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">{english ? 'Relaunch by WhatsApp' : 'Relancer sur WhatsApp'}</a> : null}
          {!phone ? <p className="text-sm text-stone-500">{english ? 'No WhatsApp phone is available.' : 'Aucun numéro WhatsApp disponible.'}</p> : null}
        </div>
      </details>
    </div>
  );
}

function AdminColumnChart({ values }: { values: { label: string; value: number; color: string }[] }) {
  const max = Math.max(...values.map((item) => item.value), 1);
  return (
    <div className="mt-6 flex h-64 items-end justify-around gap-3 border-b border-l border-stone-200 px-4 pb-0 pt-6 sm:gap-8" aria-label="Graphique en colonnes de l’activité">
      {values.map((item) => {
        const height = item.value > 0 ? Math.max((item.value / max) * 100, 8) : 2;
        return (
          <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className="text-sm font-semibold text-stone-800">{item.value}</span>
            <div className={`w-full max-w-16 rounded-t-md ${item.color} transition-all`} style={{ height: `${height}%` }} role="img" aria-label={`${item.label}: ${item.value}`} />
            <span className="max-w-24 text-center text-xs leading-tight text-stone-600">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function AdminUsersPieChart({ stats }: { stats: Pick<AdminStats, 'users' | 'artisans' | 'clients'> }) {
  const others = Math.max(stats.users - stats.artisans - stats.clients, 0);
  const total = Math.max(stats.users, 1);
  const artisanPercent = (stats.artisans / total) * 100;
  const clientPercent = (stats.clients / total) * 100;
  const pie = `conic-gradient(#b45309 0 ${artisanPercent}%, #2563eb ${artisanPercent}% ${artisanPercent + clientPercent}%, #78716c ${artisanPercent + clientPercent}% 100%)`;

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-stone-900">Répartition des utilisateurs</h2>
      <p className="mt-1 text-sm text-stone-600">Artisans, clients et autres profils.</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-8">
        <div className="h-40 w-40 rounded-full" style={{ background: pie }} role="img" aria-label="Répartition des utilisateurs" />
        <div className="space-y-3 text-sm">
          <div><span className="mr-2 inline-block h-3 w-3 rounded-full bg-amber-700" />Artisans : <strong>{stats.artisans}</strong></div>
          <div><span className="mr-2 inline-block h-3 w-3 rounded-full bg-blue-600" />Clients : <strong>{stats.clients}</strong></div>
          <div><span className="mr-2 inline-block h-3 w-3 rounded-full bg-stone-500" />Autres : <strong>{others}</strong></div>
        </div>
      </div>
    </section>
  );
}

function AdminListingsBarChart({ listings }: { listings: Listing[] }) {
  const active = listings.filter((listing) => listing.status === 'active').length;
  const inactive = listings.filter((listing) => listing.status === 'inactive').length;
  const max = Math.max(active, inactive, 1);
  return (
    <section className="rounded-lg border border-stone-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-stone-900">État des annonces</h2>
      <p className="mt-1 text-sm text-stone-600">Annonces visibles et désactivées.</p>
      <div className="mt-8 space-y-6">
        {[{ label: 'Actives', value: active, color: 'bg-green-600' }, { label: 'Désactivées', value: inactive, color: 'bg-stone-500' }].map((item) => (
          <div key={item.label}>
            <div className="mb-2 flex justify-between text-sm"><span className="font-medium text-stone-700">{item.label}</span><strong>{item.value}</strong></div>
            <div className="h-5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-label={item.label} aria-valuenow={item.value} aria-valuemin={0} aria-valuemax={active + inactive}>
              <div className={`h-full rounded-full ${item.color} transition-all`} style={{ width: `${Math.max((item.value / max) * 100, item.value ? 4 : 0)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

const KYC_LABELS: Record<string, string> = {
  piece_identite: "Pièce d'identité",
  photo_atelier: "Photo de l'atelier",
  photo_produit_1: "Photo produit 1",
  photo_produit_2: "Photo produit 2",
  photo_produit_3: "Photo produit 3",
  video_vendeur_produit: "Vidéo vendeur avec produit",
  photo_produit: "Photo du produit seul",
  photo_produit_emballe: "Photo du produit emballé",
  photo_vendeur_produit: "Photo vendeur avec produit",
};

function ShopsAdmin({
  shops,
  page,
  pageSize,
  onPageChange,
  onReview,
  onAction,
  canDelete,
}: {
  shops: Shop[];
  page: number;
  pageSize: number;
  onPageChange: (newPage: number | ((p: number) => number)) => void;
  onReview: (id: string, approve: boolean, reason?: string) => Promise<void>;
  onAction: (action: () => Promise<unknown>) => Promise<void>;
  canDelete: boolean;
}) {
  const { language } = useLanguage();
  const english = language === 'en';
  const [activeDoc, setActiveDoc] = useState<{ url: string; label: string; shopName: string } | null>(null);
  const [expandedShops, setExpandedShops] = useState<Record<string, boolean>>({});
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [rejectingShopId, setRejectingShopId] = useState<string | null>(null);
  const [shopRejectionReason, setShopRejectionReason] = useState('');

  useEffect(() => {
    const documentsToLoad = shops
      .filter((shop) => expandedShops[shop.id])
      .flatMap((shop) => (shop.kycDocuments ?? []).filter((doc) => doc.publicId).map((doc) => ({ shopId: shop.id, label: doc.label })));
    void Promise.all(documentsToLoad.map(async ({ shopId, label }) => {
      const key = `${shopId}:${label}`;
      if (signedUrls[key]) return;
      try {
        const result = await api.adminKycUrl(shopId, label);
        setSignedUrls((previous) => ({ ...previous, [key]: result.url }));
      } catch {
        // Le document reste indisponible si l’URL signée ne peut pas être générée.
      }
    }));
  }, [expandedShops, shops, signedUrls]);

  const toggleExpand = (shopId: string) => {
    setExpandedShops((prev) => ({ ...prev, [shopId]: !prev[shopId] }));
  };

  return (
    <>
      <section className="overflow-hidden rounded-lg border border-stone-200 bg-white shadow-xs">
        <div className="border-b border-stone-200 p-5">
          <h2 className="font-semibold">{english ? 'Shop validation & KYC evidence' : 'Validation des boutiques & Preuves KYC'} ({shops.length})</h2>
          <p className="mt-1 text-sm text-stone-600">
            {english ? 'Review identity documents, workshop photos and seller videos before validation.' : 'Vérifiez les pièces justificatives, photos d\'atelier et vidéos téléversées par les vendeurs avant validation.'}
          </p>
        </div>
        <div className="divide-y divide-stone-100">
          {shops.length === 0 ? (
            <p className="p-5 text-sm text-stone-600">{english ? 'No shops registered.' : 'Aucune boutique enregistrée.'}</p>
          ) : (
            shops.slice(page * pageSize, (page + 1) * pageSize).map((shop) => (
              <div key={shop.id} className="flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base font-semibold text-stone-900">{shop.name}</p>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium capitalize text-stone-700">{shop.type}</span>
                      {shop.isWomenLed && (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                          {english ? '👩‍🎨 Women-led' : '👩‍🎨 Entrepreneuriat Féminin'}
                        </span>
                      )}
                      {shop.isCooperative && (
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                          {english ? '🤝 Cooperative / GIC' : '🤝 Coopérative / GIC'}
                        </span>
                      )}
                      {shop.verifiedBadge && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">✓ {english ? 'Verified' : 'Vérifié'}</span>
                      )}
                      {shop.topSellerBadge && (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">★ {english ? 'Top seller' : 'Top vendeur'}</span>
                      )}
                      {shop.identityVerified && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">✔ {english ? 'Identity verified' : 'Identité vérifiée'}</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-stone-600">
                      {english ? 'Seller' : 'Vendeur'} : <strong>{shop.seller?.name || (english ? 'Artisan' : 'Artisan')}</strong> ({shop.seller?.email}) · Mobile Money : <strong>{shop.mobileMoneyNumber}</strong>
                    </p>
                    {shop.city && (
                      <p className="text-xs text-stone-500">
                        Localisation : {shop.city} {shop.neighborhood ? `· Quartier ${shop.neighborhood}` : ''} {shop.market ? `· Lieu-dit ${shop.market}` : ''}
                      </p>
                    )}
                    <p className="mt-1 text-sm">
                      <span
                        className={`inline-block font-medium px-2 py-0.5 rounded text-xs ${
                          shop.status === 'active'
                            ? 'bg-green-100 text-green-800'
                            : shop.status === 'pending'
                              ? 'bg-orange-100 text-orange-800 font-bold'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {shop.status === 'pending'
                          ? (english ? '⏳ Pending manual validation' : '⏳ En attente de validation manuelle')
                          : shop.status === 'active'
                            ? (english ? '✓ Active' : '✓ Active')
                            : shop.status === 'rejected'
                              ? `${english ? 'Rejected' : 'Rejetée'} — ${shop.rejectionReason ?? ''}`
                              : (english ? 'Suspended' : 'Suspendue')}
                      </span>
                    </p>
                  </div>
                  {shop.status === 'pending' && (
                    <div className="flex gap-2">
                      {canDelete ? <button
                        onClick={() => onReview(shop.id, true)}
                        className="rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 shadow-sm"
                      >
                        {english ? 'Approve shop' : 'Approuver la boutique'}
                      </button> : null}
                      <button type="button" onClick={() => { setRejectingShopId(shop.id); setShopRejectionReason(''); }} className="rounded-md bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                        {english ? 'Reject' : 'Rejeter'}
                      </button>
                    </div>
                  )}
                  {shop.status !== 'pending' && (
                    <div className="flex gap-2">
                      {canDelete ? (
                        <button
                          onClick={() => {
                            if (shop.identityVerified || confirm(english ? `Confirm that you checked the identity document for “${shop.name}”?` : `Confirmez-vous avoir contrôlé la pièce d'identité de « ${shop.name} » ?`)) {
                              void onAction(() => api.adminSetShopIdentityVerified(shop.id, !shop.identityVerified));
                            }
                          }}
                          className="rounded-md bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          {shop.identityVerified ? (english ? 'Remove “Identity verified”' : 'Retirer « Identité vérifiée »') : (english ? 'Mark identity as verified' : 'Marquer l’identité vérifiée')}
                        </button>
                      ) : null}
                      <button
                        onClick={() => void onAction(() => api.adminSetShopStatus(shop.id, shop.status === 'active' ? 'suspended' : 'active'))}
                        className="rounded-md bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100"
                      >
                        {shop.status === 'active' ? (english ? 'Disable' : 'Désactiver') : (english ? 'Reactivate' : 'Réactiver')}
                      </button>
                      <button
                        onClick={() => {
                            if (confirm(english ? `Permanently delete shop “${shop.name}”?` : `Supprimer définitivement la boutique « ${shop.name} » ?`)) void onAction(() => api.adminDeleteShop(shop.id));
                        }}
                        className="rounded-md bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        {english ? 'Delete' : 'Supprimer'}
                      </button>
                    </div>
                  )}
                </div>

                {rejectingShopId === shop.id ? (
                  <div className="space-y-3 rounded-md border border-red-200 bg-red-50/40 p-4">
                    <label htmlFor={`shop-rejection-${shop.id}`} className="block text-sm font-medium text-stone-800">{english ? 'Rejection reason (optional)' : 'Motif du rejet (facultatif)'}</label>
                    <textarea id={`shop-rejection-${shop.id}`} value={shopRejectionReason} onChange={(event) => setShopRejectionReason(event.target.value)} rows={3} className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
                    <AiTextSuggestion task="reponse_admin" input={shopRejectionReason} context={`Rédiger un motif administratif factuel et constructif pour la boutique ${shop.name}. Type: ${shop.type}. Métier: ${shop.category || 'non renseigné'}. Localisation: ${[shop.neighborhood, shop.city].filter(Boolean).join(', ') || 'non renseignée'}. Description: ${shop.description}. Expliquer seulement les éléments à corriger ou compléter à partir de ces faits; ne pas inventer de règle, preuve manquante ni délai.`} onApply={setShopRejectionReason} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void onAction(async () => { await onReview(shop.id, false, shopRejectionReason.trim() || undefined); setRejectingShopId(null); setShopRejectionReason(''); })} className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white">{english ? 'Confirm rejection' : 'Confirmer le refus'}</button>
                      <button type="button" onClick={() => setRejectingShopId(null)} className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700">{english ? 'Cancel' : 'Annuler'}</button>
                    </div>
                  </div>
                ) : null}

                {/* Galerie des pièces justificatives KYC (Collapsible) */}
                <div className="rounded-lg border border-stone-200 bg-stone-50 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleExpand(shop.id)}
                    className="flex w-full items-center justify-between p-3.5 text-left transition hover:bg-stone-100"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-stone-700">
                      📂 {english ? 'Identity documents and KYC evidence' : 'Pièces justificatives et preuves KYC'} ({shop.kycDocuments?.length || 0})
                    </span>
                    <span className="text-xs font-medium text-amber-800 flex items-center gap-1">
                      {expandedShops[shop.id] ? (english ? 'Hide images ▲' : 'Masquer les images ▲') : (english ? 'Show images ▼' : 'Afficher les images ▼')}
                    </span>
                  </button>

                  {expandedShops[shop.id] && (
                    <div className="border-t border-stone-200 p-3.5 bg-white">
                      {(!shop.kycDocuments || shop.kycDocuments.length === 0) ? (
                        <p className="text-xs text-stone-500 italic">{english ? 'No documents uploaded.' : 'Aucun document téléversé.'}</p>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          {shop.kycDocuments.map((doc, idx) => {
                            const signedUrl = signedUrls[`${shop.id}:${doc.label}`];
                            const fileUrl = signedUrl ?? (doc.url.startsWith('http') ? doc.url : `${API_URL}${doc.url}`);
                            const isVideo = doc.resourceType === 'video' || doc.format === 'mp4' || doc.format === 'mov' || doc.label.includes('video');
                            const labelText = KYC_LABELS[doc.label] || doc.label;

                            return (
                              <div
                                key={idx}
                                className="group relative flex flex-col items-center overflow-hidden rounded-md border border-stone-300 bg-white p-2 shadow-xs transition hover:border-amber-600 hover:shadow-sm w-36"
                              >
                                <div
                                  onClick={async () => {
                                    const url = signedUrl ?? (doc.publicId ? (await api.adminKycUrl(shop.id, doc.label)).url : fileUrl);
                                    setActiveDoc({ url, label: labelText, shopName: shop.name });
                                  }}
                                  className="relative flex h-24 w-full cursor-pointer items-center justify-center overflow-hidden rounded bg-stone-100"
                                >
                                  {isVideo ? (
                                    <div className="flex flex-col items-center justify-center text-stone-500">
                                      <span className="text-2xl">🎬</span>
                                      <span className="mt-1 text-[10px] font-medium">Vidéo</span>
                                    </div>
                                  ) : (
                                    <Image
                                      src={fileUrl}
                                      alt={labelText}
                                      fill
                                      unoptimized
                                      sizes="144px"
                                      className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                                      onError={(e) => {
                                        (e.target as HTMLElement).style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                                    🔍 Agrandir
                                  </span>
                                </div>
                                <span className="mt-2 text-center text-[11px] font-medium leading-tight text-stone-800 line-clamp-2">
                                  {labelText}
                                </span>
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 text-[10px] text-amber-700 underline hover:text-amber-900"
                                >
                                  Ouvrir l&apos;original ↗
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
        {shops.length > pageSize && (
          <div className="p-4 border-t border-stone-100">
            <Pagination
              page={page}
              hasPrevious={page > 0}
              hasNext={(page + 1) * pageSize < shops.length}
              onPrevious={() => onPageChange((p) => Math.max(0, p - 1))}
              onNext={() => onPageChange((p) => p + 1)}
            />
          </div>
        )}
      </section>

      {/* Modal d'aperçu plein écran du document */}
      {activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setActiveDoc(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-lg bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-semibold text-stone-900">{activeDoc.label}</h3>
                <p className="text-xs text-stone-500">Boutique : {activeDoc.shopName}</p>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={activeDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
                >
                  Ouvrir dans un nouvel onglet ↗
                </a>
                <button
                  onClick={() => setActiveDoc(null)}
                  className="rounded-full bg-stone-100 p-1.5 text-stone-600 hover:bg-stone-200"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="mt-4 flex max-h-[70vh] items-center justify-center overflow-auto rounded bg-stone-900/5 p-2">
              {activeDoc.url.toLowerCase().endsWith('.mp4') || activeDoc.url.toLowerCase().endsWith('.mov') || activeDoc.label.toLowerCase().includes('vidéo') ? (
                <video src={activeDoc.url} controls className="max-h-[65vh] w-auto rounded shadow-sm" autoPlay />
              ) : (
                <Image src={activeDoc.url} alt={activeDoc.label} width={1400} height={1000} unoptimized className="h-auto max-h-[65vh] w-auto rounded object-contain shadow-sm" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function RecentOrders({
  orders,
  page,
  pageSize,
  onPageChange,
}: {
  orders: Order[];
  page: number;
  pageSize: number;
  onPageChange: (newPage: number | ((p: number) => number)) => void;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-stone-200 bg-white">
      <div className="border-b border-stone-200 p-5">
        <h2 className="font-semibold">Dernières commandes ({orders.length})</h2>
        <p className="mt-1 text-sm text-stone-600">Suivi des transactions les plus récentes.</p>
      </div>
      <div className="divide-y divide-stone-100">
        {orders.length === 0 ? (
          <p className="p-5 text-sm text-stone-600">Aucune commande pour le moment.</p>
        ) : (
          orders.slice(page * pageSize, (page + 1) * pageSize).map((order) => (
            <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{order.listing?.title ?? 'Annonce supprimée'}</p>
                <p className="text-sm text-stone-600">
                  {order.buyer?.name} → {order.seller?.name} · {order.paymentMethod}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">{formatXAF(order.totalPrice)}</span>
                <StatusBadge status={order.status} />
              </div>
            </div>
          ))
        )}
      </div>
      {orders.length > pageSize && (
        <div className="p-4 border-t border-stone-100">
          <Pagination
            page={page}
            hasPrevious={page > 0}
            hasNext={(page + 1) * pageSize < orders.length}
            onPrevious={() => onPageChange((p) => Math.max(0, p - 1))}
            onNext={() => onPageChange((p) => p + 1)}
          />
        </div>
      )}
    </section>
  );
}

type AdminPromotionCode = { id: string; code: string; discountPercent: number; active: boolean; expiresAt: string | null; usedCount: number; maxUses: number | null; allowedPlanSlugs: string[] | null; createdAt: string };
const PROMOTION_PLAN_OPTIONS = [
  ['visibilite-7', 'Boost', 'Boost'],
  ['local-plus', 'Pro', 'Pro'],
  ['premium-growth', 'Premium', 'Premium'],
] as const;

function AdminSubscriptions({ subscriptions, promotionCodes, onAction }: { subscriptions: AdminSubscription[]; promotionCodes: AdminPromotionCode[]; onAction: (action: () => Promise<unknown>) => Promise<void> }) {
  const { language } = useLanguage();
  const english = language === 'en';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<AdminSubscription['status'] | 'all'>('all');
  const [page, setPage] = useState(0);
  const [promotionCode, setPromotionCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('10');
  const [expiresAt, setExpiresAt] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [allowedPlanSlugs, setAllowedPlanSlugs] = useState<string[]>([]);
  const normalizedSearch = search.trim().toLowerCase();
  const filteredSubscriptions = subscriptions.filter((subscription) => {
    const haystack = [
      subscription.user?.name,
      subscription.user?.email,
      subscription.plan?.name,
      subscription.plan?.slug,
      subscription.paymentReference,
    ].filter(Boolean).join(' ').toLowerCase();
    return (!normalizedSearch || haystack.includes(normalizedSearch)) && (status === 'all' || subscription.status === status);
  });

  const statusLabels: Record<AdminSubscription['status'], string> = {
    pending: english ? 'Pending' : 'En attente',
    active: english ? 'Active' : 'Active',
    failed: english ? 'Failed' : 'Échec',
    cancelled: english ? 'Cancelled' : 'Annulée',
  };

  return (
    <section className="space-y-6 rounded-lg border border-stone-200 bg-white p-5">
      <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
        <h2 className="font-semibold text-stone-900">{english ? 'Promo codes' : 'Codes promotionnels'}</h2>
        <p className="mt-1 text-sm text-stone-600">{english ? 'Create discounts from 10% to 100% for subscriptions.' : 'Créez des remises de 10 % à 100 % pour les abonnements.'}</p>
        <form className="mt-3 grid gap-3 md:grid-cols-[1fr_130px_150px_150px_auto]" onSubmit={(event) => { event.preventDefault(); void onAction(async () => { await api.adminCreatePromotionCode({ code: promotionCode, discountPercent: Number(discountPercent), expiresAt: expiresAt || null, maxUses: maxUses ? Number(maxUses) : null, allowedPlanSlugs: allowedPlanSlugs.length ? allowedPlanSlugs : null }); setPromotionCode(''); setDiscountPercent('10'); setExpiresAt(''); setMaxUses(''); setAllowedPlanSlugs([]); }); }}>
          <input required value={promotionCode} onChange={(event) => setPromotionCode(event.target.value.toUpperCase())} pattern="[A-Za-z0-9_-]{3,40}" placeholder={english ? 'E.g. PILOTE2026' : 'Ex : PILOTE2026'} className="rounded-md border border-stone-300 px-3 py-2 text-sm uppercase" />
          <input required type="number" min="10" max="100" step="1" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)} placeholder={english ? 'Discount %' : 'Remise %'} className="rounded-md border border-stone-300 px-3 py-2 text-sm" />
          <input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="rounded-md border border-stone-300 px-3 py-2 text-sm" />
          <input type="number" min="1" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} placeholder={english ? 'Max uses' : 'Utilisations max'} className="rounded-md border border-stone-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800">{english ? 'Create code' : 'Créer le code'}</button>
          <fieldset className="md:col-span-5 rounded-md border border-amber-200 bg-white p-3"><legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{english ? 'Allowed plans' : 'Plans autorisés'}</legend><div className="flex flex-wrap gap-3">{PROMOTION_PLAN_OPTIONS.map(([slug, labelFr, labelEn]) => <label key={slug} className="flex items-center gap-2 text-sm text-stone-700"><input type="checkbox" checked={allowedPlanSlugs.includes(slug)} onChange={() => setAllowedPlanSlugs((current) => current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug])} />{english ? labelEn : labelFr}</label>)}<span className="text-xs text-stone-500">{english ? 'No selection = all plans' : 'Aucun choix = tous les plans'}</span></div></fieldset>
        </form>
        {promotionCodes.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b border-amber-200 text-xs uppercase tracking-wide text-stone-500"><tr><th className="px-2 py-2">{english ? 'Code' : 'Code'}</th><th className="px-2 py-2">{english ? 'Discount' : 'Remise'}</th><th className="px-2 py-2">{english ? 'Plans' : 'Plans'}</th><th className="px-2 py-2">{english ? 'Expiration' : 'Expiration'}</th><th className="px-2 py-2">{english ? 'Uses' : 'Utilisations'}</th><th className="px-2 py-2">{english ? 'Status' : 'État'}</th><th className="px-2 py-2" /></tr></thead><tbody>{promotionCodes.map((promo) => <tr key={promo.id} className="border-b border-amber-100 last:border-0"><td className="px-2 py-2 font-semibold">{promo.code}</td><td className="px-2 py-2">{promo.discountPercent}%</td><td className="px-2 py-2">{promo.allowedPlanSlugs?.length ? promo.allowedPlanSlugs.join(', ') : english ? 'All' : 'Tous'}</td><td className="px-2 py-2">{promo.expiresAt ? new Date(promo.expiresAt).toLocaleDateString(english ? 'en-GB' : 'fr-FR') : english ? 'No expiry' : 'Sans expiration'}</td><td className="px-2 py-2">{promo.usedCount}{promo.maxUses ? ` / ${promo.maxUses}` : ''}</td><td className="px-2 py-2">{promo.active ? (english ? 'Active' : 'Actif') : (english ? 'Disabled' : 'Désactivé')}</td><td className="px-2 py-2 text-right"><button type="button" onClick={() => void onAction(() => api.adminSetPromotionCodeActive(promo.id, !promo.active))} className="text-xs font-medium text-amber-800 underline">{promo.active ? (english ? 'Disable' : 'Désactiver') : (english ? 'Enable' : 'Activer')}</button></td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-stone-500">{english ? 'No code created yet.' : 'Aucun code créé.'}</p>}
      </div>
      <div>
        <h2 className="font-semibold">{english ? 'Subscription management' : 'Gestion des abonnements'} ({filteredSubscriptions.length}/{subscriptions.length})</h2>
        <p className="mt-1 text-sm text-stone-600">{english ? 'Track subscribed plans, payments and expiry dates.' : 'Suivez les plans souscrits, les paiements et les dates d’expiration.'}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_220px]">
        <input
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          placeholder={english ? 'Artisan, email, plan or reference...' : 'Artisan, e-mail, plan ou référence...'}
          className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
        />
        <select value={status} onChange={(event) => { setStatus(event.target.value as AdminSubscription['status'] | 'all'); setPage(0); }} className="rounded-md border border-stone-300 px-3 py-2 text-sm">
          <option value="all">{english ? 'All statuses' : 'Tous les statuts'}</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {!filteredSubscriptions.length ? (
        <p className="rounded-md bg-stone-50 p-4 text-sm text-stone-600">{english ? 'No subscription matches your search.' : 'Aucun abonnement ne correspond à votre recherche.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-3 py-3">{english ? 'Artisan' : 'Artisan'}</th>
                <th className="px-3 py-3">{english ? 'Plan' : 'Plan'}</th>
                <th className="px-3 py-3">{english ? 'Amount' : 'Montant'}</th>
                <th className="px-3 py-3">{english ? 'Status' : 'Statut'}</th>
                <th className="px-3 py-3">{english ? 'Expiry' : 'Expiration'}</th>
                <th className="px-3 py-3">{english ? 'Payment' : 'Paiement'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredSubscriptions.slice(page * 10, (page + 1) * 10).map((subscription) => (
                <tr key={subscription.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-3 py-3">
                    <p className="font-medium text-stone-900">{subscription.user?.name ?? (english ? 'Deleted user' : 'Utilisateur supprimé')}</p>
                    <p className="text-xs text-stone-500">{subscription.user?.email ?? '—'}</p>
                  </td>
                  <td className="px-3 py-3 text-stone-700">{subscription.plan?.name ?? (english ? 'Deleted plan' : 'Plan supprimé')}</td>
                  <td className="px-3 py-3 font-medium text-stone-900">{formatXAF(subscription.amount)}</td>
                  <td className="px-3 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${subscription.status === 'active' ? 'bg-emerald-100 text-emerald-700' : subscription.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-700'}`}>
                      {statusLabels[subscription.status]}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-stone-600">{subscription.endDate ? new Date(subscription.endDate).toLocaleDateString(english ? 'en-GB' : 'fr-FR') : '—'}</td>
                  <td className="px-3 py-3 text-xs text-stone-500">
                    {subscription.paymentStatus === 'pending' ? (english ? 'Payment pending (pilot)' : 'Paiement en attente (pilote)')
                      : subscription.paymentStatus === 'not_required' ? (english ? 'No payment required' : 'Aucun paiement requis')
                        : subscription.paymentReference ?? subscription.provider}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filteredSubscriptions.length > 10 ? <Pagination page={page} hasPrevious={page > 0} hasNext={(page + 1) * 10 < filteredSubscriptions.length} onPrevious={() => setPage((current) => Math.max(0, current - 1))} onNext={() => setPage((current) => current + 1)} /> : null}
    </section>
  );
}

function AdminOrders({
  orders,
  canManage,
  onCancel,
  onRefund,
}: {
  orders: Order[];
  canManage: boolean;
  onCancel: (id: string) => Promise<void>;
  onRefund: (id: string) => Promise<void>;
}) {
  const { language } = useLanguage();
  const english = language === 'en';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Order['status'] | 'all'>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const normalizedSearch = search.trim().toLowerCase();
  const filteredOrders = orders.filter((order) => {
    const haystack = [order.id, order.listing?.title, order.buyer?.name, order.buyer?.email, order.seller?.name, order.seller?.email, order.paymentMethod]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return (!normalizedSearch || haystack.includes(normalizedSearch)) && (status === 'all' || order.status === status);
  });

  return (
    <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
      <div>
        <h2 className="font-semibold">{english ? 'Order management' : 'Gestion des commandes'} ({filteredOrders.length}/{orders.length})</h2>
        <p className="mt-1 text-sm text-stone-600">{english ? 'Search for an order, review all details, cancel it, or record a refund.' : 'Recherchez une commande, consultez tous ses détails, annulez-la ou enregistrez un remboursement.'}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_220px]">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={english ? 'ID, customer, seller, item, email...' : 'ID, client, vendeur, article, e-mail...'} className="rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600" />
        <select value={status} onChange={(event) => { setStatus(event.target.value as Order['status'] | 'all'); setPage(0); }} className="rounded-md border border-stone-300 px-3 py-2 text-sm">
          <option value="all">{english ? 'All statuses' : 'Tous les statuts'}</option>
          <option value="pending">{english ? 'Pending' : 'En attente'}</option>
          <option value="confirmed">{english ? 'Confirmed' : 'Confirmées'}</option>
          <option value="completed">{english ? 'Completed' : 'Terminées'}</option>
          <option value="cancelled">{english ? 'Cancelled' : 'Annulées'}</option>
        </select>
      </div>
      {!filteredOrders.length ? <p className="rounded-md bg-stone-50 p-4 text-sm text-stone-600">{english ? 'No order matches your search.' : 'Aucune commande ne correspond à votre recherche.'}</p> : (
        <div className="divide-y divide-stone-100">
          {filteredOrders.slice(page * 10, (page + 1) * 10).map((order) => {
            const isExpanded = expanded === order.id;
            const canCancel = order.status !== 'cancelled' && order.status !== 'completed';
            const canRefund = order.payment?.status === 'confirmed' || order.payment?.status === 'captured';
            return (
              <article key={order.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{order.listing?.title ?? (english ? 'Deleted listing' : 'Annonce supprimée')}</p>
                    <p className="text-sm text-stone-600">{order.buyer?.name ?? (english ? 'Customer' : 'Client')} → {order.seller?.name ?? (english ? 'Seller' : 'Vendeur')} · {formatXAF(order.totalPrice)}</p>
                    <p className="text-xs text-stone-500">{english ? 'Ref.' : 'Réf.'} {order.id} · {new Date(order.createdAt).toLocaleString(english ? 'en-GB' : 'fr-FR')}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={order.status} />
                    <button onClick={() => setExpanded(isExpanded ? null : order.id)} className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
                      {isExpanded ? (english ? 'Collapse' : 'Réduire') : (english ? 'View details' : 'Voir les détails')}
                    </button>
                  </div>
                </div>
                {isExpanded ? (
                  <div className="mt-4 grid gap-3 rounded-md bg-stone-50 p-4 text-sm text-stone-700 sm:grid-cols-2">
                    <p><strong>{english ? 'Customer' : 'Client'} :</strong> {order.buyer?.name} · {order.buyer?.email}</p>
                    <p><strong>{english ? 'Seller' : 'Vendeur'} :</strong> {order.seller?.name} · {order.seller?.email}</p>
                    <p><strong>{english ? 'Quantity' : 'Quantité'} :</strong> {order.quantity}</p>
                    <p><strong>{english ? 'Payment' : 'Paiement'} :</strong> {order.paymentMethod} · {order.payment?.status ?? (english ? 'not created' : 'non créé')}</p>
                    <p><strong>{english ? 'Delivery' : 'Livraison'} :</strong> {order.deliveryMethod === 'workshop' ? (english ? 'Pickup at the workshop' : "Retrait à l'atelier") : order.deliveryMethod === 'home' ? (english ? 'Home delivery' : 'Livraison à domicile') : `${english ? 'Carrier' : 'Transporteur'}${order.deliveryAddress ? ` · ${order.deliveryAddress}` : ''}`}</p>
                    {order.deliveryMethod === 'carrier' ? <p><strong>{english ? 'Tracking' : 'Suivi'} :</strong> {order.deliveryStatus}{order.deliveryTrackingId ? ` · ${order.deliveryTrackingId}` : ''}</p> : null}
                    {order.cancellationReason ? <p className="sm:col-span-2"><strong>{english ? 'Reason' : 'Motif'} :</strong> {order.cancellationReason}</p> : null}
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      {canManage && canCancel ? <button onClick={() => { if (window.confirm(english ? 'Cancel this order and restock inventory?' : 'Annuler cette commande et restituer le stock ?')) void onCancel(order.id); }} className="rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700">{english ? 'Cancel order' : 'Annuler la commande'}</button> : null}
                      {canManage && canRefund ? <button onClick={() => { if (window.confirm(english ? 'Record the refund for this payment?' : 'Enregistrer le remboursement de ce paiement ?')) void onRefund(order.id); }} className="rounded-md bg-amber-700 px-3 py-2 text-xs font-medium text-white hover:bg-amber-800">{english ? 'Refund' : 'Rembourser'}</button> : null}
                      {(!canManage || (!canCancel && !canRefund)) ? <span className="text-xs text-stone-500">{english ? 'Read-only.' : 'Lecture seule.'}</span> : null}
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      {filteredOrders.length > 10 ? <Pagination page={page} hasPrevious={page > 0} hasNext={(page + 1) * 10 < filteredOrders.length} onPrevious={() => setPage((current) => Math.max(0, current - 1))} onNext={() => setPage((current) => current + 1)} /> : null}
    </section>
  );
}
