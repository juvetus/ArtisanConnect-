'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';

type Proposal = Awaited<ReturnType<typeof api.getGroupConnectors>>['proposals'][number];

const platformLabels = {
  meta: 'Meta / Facebook Groups',
  whatsapp: 'WhatsApp Groups',
  linkedin: 'LinkedIn Organization Page',
  google: 'Google',
};

export default function AdminGroupConnectorsPage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  const en = language === 'en';
  const allowed = ready && user?.role === 'admin';
  const { data, error, mutate } = useSWR(allowed ? 'admin-group-connectors' : null, api.getGroupConnectors);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [drafts, setDrafts] = useState<Record<string, { enabled: boolean; keywords: string; region: string }>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true); setFailure(''); setNotice('');
    try {
      await action();
      await mutate();
      if (success) setNotice(success);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : (en ? 'Action failed.' : 'Action impossible.'));
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <p>{en ? 'Loading…' : 'Chargement…'}</p>;
  if (!allowed) return <p>{en ? 'Administrator access required.' : 'Accès administrateur requis.'}</p>;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">{en ? 'External target connectors' : 'Connecteurs de cibles externes'}</h1>
        <p className="mt-2 text-stone-600">
          {en
            ? 'The agent searches only authorized targets, proposes them, and waits for an administrator to approve a request.'
            : 'L’agent recherche uniquement les cibles autorisées, les propose, puis attend la validation d’un administrateur avant toute demande.'}
        </p>
      </header>
      {(error || failure) && <p role="alert" className="rounded-md bg-red-50 p-4 text-red-700">{failure || error?.message}</p>}
      {notice && <p role="status" className="rounded-md bg-green-50 p-4 text-green-800">{notice}</p>}

      <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
        <h2 className="text-xl font-semibold">{en ? 'Connectors' : 'Connecteurs'}</h2>
        {data?.connectors.map((connector) => {
          const draft = drafts[connector.platform] ?? {
            enabled: connector.enabled,
            keywords: connector.keywords.join(', '),
            region: connector.region ?? '',
          };
          return (
            <article key={connector.platform} className="grid gap-4 rounded-lg border border-stone-200 p-4 md:grid-cols-[1fr_240px]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{platformLabels[connector.platform]}</h3>
                  <span className={`rounded-full px-2 py-1 text-xs ${connector.enabled ? 'bg-green-100 text-green-800' : 'bg-stone-100 text-stone-700'}`}>
                    {connector.enabled ? (en ? 'Enabled' : 'Activé') : (en ? 'Disabled' : 'Désactivé')}
                  </span>
                  {!connector.adapterAvailable && <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-900">{en ? 'Adapter not implemented' : 'Adaptateur non implémenté'}</span>}
                </div>
                <p className="mt-2 text-sm text-stone-600">
                  {connector.platform === 'meta'
                    ? (en
                      ? 'Uses the official Meta Graph API and searches only groups accessible to the authorized account.'
                      : 'Utilise l’API officielle Meta et recherche uniquement les groupes accessibles au compte autorisé.')
                    : connector.platform === 'whatsapp'
                      ? (en
                        ? 'Uses the official WhatsApp Groups API. It lists only active groups managed by the configured business phone number.'
                        : 'Utilise l’API officielle WhatsApp Groups. Elle liste uniquement les groupes actifs gérés par le numéro professionnel configuré.')
                      : connector.platform === 'linkedin'
                        ? (en
                          ? 'Uses the official LinkedIn Organization Lookup and Posts APIs. It targets only the configured company page.'
                          : 'Utilise les API officielles LinkedIn Organization Lookup et Posts. Il cible uniquement la page entreprise configurée.')
                        : connector.platform === 'google'
                          ? (en
                            ? 'Uses the official Google Workspace Directory API. It lists only groups in the configured domain.'
                            : 'Utilise l’API officielle Google Workspace Directory. Elle liste uniquement les groupes du domaine configuré.')
                          : (en ? 'Reserved for a future official connector.' : 'Réservé à un futur connecteur officiel.')}
                </p>
                {connector.platform === 'meta' && <p className="mt-2 text-xs text-stone-500">{en ? 'Requires META_ACCESS_TOKEN and groups_access_member_info approval.' : 'Requiert META_ACCESS_TOKEN et l’autorisation groups_access_member_info.'}</p>}
                {connector.platform === 'whatsapp' && <p className="mt-2 text-xs text-stone-500">{en ? 'Requires WhatsApp Business OBA eligibility, WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID. It cannot discover unrelated external groups.' : 'Requiert l’éligibilité OBA WhatsApp Business, WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID. Il ne peut pas découvrir des groupes externes non liés.'}</p>}
                {connector.platform === 'linkedin' && <p className="mt-2 text-xs text-stone-500">{en ? 'Requires a 3-legged OAuth token, LINKEDIN_ORGANIZATION_VANITY, rw_organization_admin and w_organization_social.' : 'Requiert un jeton OAuth 3-legged, LINKEDIN_ORGANIZATION_VANITY, rw_organization_admin et w_organization_social.'}</p>}
                {connector.platform === 'google' && <p className="mt-2 text-xs text-stone-500">{en ? 'Requires GOOGLE_WORKSPACE_DOMAIN and GOOGLE_ACCESS_TOKEN, or a service account with delegated admin credentials.' : 'Requiert GOOGLE_WORKSPACE_DOMAIN et GOOGLE_ACCESS_TOKEN, ou un compte de service avec délégation administrateur.'}</p>}
              </div>
              <div className="space-y-2">
                <label className="block text-sm">{en ? 'Keywords' : 'Mots-clés'}<input className="field mt-1" value={draft.keywords} onChange={(event) => setDrafts({ ...drafts, [connector.platform]: { ...draft, keywords: event.target.value } })} disabled={!connector.adapterAvailable || busy} /></label>
                <label className="block text-sm">{en ? 'Region' : 'Région'}<input className="field mt-1" value={draft.region} onChange={(event) => setDrafts({ ...drafts, [connector.platform]: { ...draft, region: event.target.value } })} disabled={!connector.adapterAvailable || busy} /></label>
                <button type="button" disabled={!connector.adapterAvailable || busy} onClick={() => void run(async () => {
                  await api.configureGroupConnector(connector.platform as 'meta' | 'whatsapp' | 'linkedin' | 'google', {
                    enabled: !connector.enabled,
                    keywords: draft.keywords.split(',').map((value) => value.trim()).filter(Boolean),
                    region: draft.region.trim() || undefined,
                  });
                }, connector.enabled ? (en ? 'Connector disabled.' : 'Connecteur désactivé.') : (en ? 'Connector enabled.' : 'Connecteur activé.'))} className="w-full rounded-md bg-stone-900 px-3 py-2 text-sm text-white disabled:opacity-50">
                  {connector.enabled ? (en ? 'Disable' : 'Désactiver') : (en ? 'Enable' : 'Activer')}
                </button>
                {connector.enabled && <button type="button" disabled={busy} onClick={() => void run(() => api.searchGroupConnector(connector.platform as 'meta' | 'whatsapp' | 'linkedin' | 'google'), en ? 'Search completed.' : 'Recherche terminée.')} className="w-full rounded-md border border-amber-300 px-3 py-2 text-sm text-amber-900 disabled:opacity-50">{en ? 'Search authorized targets' : 'Rechercher les cibles autorisées'}</button>}
                {connector.lastSearchAt && <p className="text-xs text-stone-500">{en ? 'Last search' : 'Dernière recherche'} : {new Date(connector.lastSearchAt).toLocaleString()}</p>}
              </div>
            </article>
          );
        })}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{en ? 'Target proposals' : 'Propositions de cibles'}</h2>
        {!data?.proposals.length && <p className="rounded-lg border border-stone-200 bg-stone-50 p-5 text-stone-600">{en ? 'No proposal yet.' : 'Aucune proposition pour le moment.'}</p>}
        {data?.proposals.map((proposal) => (
          <ProposalCard key={proposal.id} proposal={proposal} busy={busy} en={en} message={messages[proposal.id] ?? ''} onMessage={(message) => setMessages({ ...messages, [proposal.id]: message })} onRun={run} />
        ))}
      </section>
    </div>
  );
}

function ProposalCard({ proposal, busy, en, message, onMessage, onRun }: {
  proposal: Proposal;
  busy: boolean;
  en: boolean;
  message: string;
  onMessage: (value: string) => void;
  onRun: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const statusLabels = {
    proposed: en ? 'Proposed' : 'Proposé',
    approved: en ? 'Approved' : 'Approuvé',
    rejected: en ? 'Rejected' : 'Rejeté',
    request_prepared: en ? 'Request prepared' : 'Demande préparée',
    request_sent: en ? 'Request sent' : 'Demande envoyée',
  };
  return (
    <article className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase text-amber-800">{platformLabels[proposal.platform]} · {proposal.relevanceScore}%</p>
          <h3 className="mt-1 text-lg font-semibold">{proposal.name}</h3>
          <p className="mt-1 text-sm text-stone-600">{proposal.reason}</p>
        </div>
        <span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{statusLabels[proposal.status]}</span>
      </div>
      {proposal.description && <p className="text-sm text-stone-700">{proposal.description}</p>}
      <a href={proposal.url} target="_blank" rel="noreferrer" className="text-sm text-amber-800 underline">{en ? 'Open official group' : 'Ouvrir le groupe officiel'}</a>
      {proposal.status === 'proposed' && <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => void onRun(() => api.reviewGroupProposal(proposal.id, 'approve'), en ? 'Proposal approved.' : 'Proposition approuvée.')} className="rounded-md bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-50">{en ? 'Approve' : 'Approuver'}</button>
        <button type="button" disabled={busy} onClick={() => void onRun(() => api.reviewGroupProposal(proposal.id, 'reject'), en ? 'Proposal rejected.' : 'Proposition rejetée.')} className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-50">{en ? 'Reject' : 'Rejeter'}</button>
      </div>}
      {proposal.status === 'approved' && <div className="space-y-3">
        <button type="button" disabled={busy} onClick={() => {
          const recruitmentUrl = new URL('/artisan-interest', window.location.origin);
          recruitmentUrl.searchParams.set('sourceProposalId', proposal.id);
          onMessage(en
            ? `Are you an artisan interested in joining ArtisanConnect? Submit your professional details for review. An administrator will review your application before sending an invitation.\n${recruitmentUrl.toString()}`
            : `Vous êtes artisan et souhaitez rejoindre ArtisanConnect ? Transmettez vos informations professionnelles pour examen. Un administrateur étudiera votre candidature avant tout envoi d’invitation.\n${recruitmentUrl.toString()}`);
        }} className="rounded-md border border-amber-300 px-4 py-2 text-sm text-amber-900 disabled:opacity-50">
          {en ? 'Use artisan recruitment message' : 'Insérer l’appel à artisans'}
        </button>
        <button type="button" disabled={busy} onClick={() => {
          const recruitmentUrl = new URL('/company-interest', window.location.origin);
          recruitmentUrl.searchParams.set('sourceProposalId', proposal.id);
          onMessage(en
            ? `Does your company want to learn about relevant opportunities? Submit your details and choose whether ArtisanConnect may contact you.\n${recruitmentUrl.toString()}`
            : `Votre entreprise souhaite connaître les opportunités adaptées à son activité ? Transmettez vos informations et choisissez si ArtisanConnect peut vous contacter.\n${recruitmentUrl.toString()}`);
        }} className="rounded-md border border-amber-300 px-4 py-2 text-sm text-amber-900 disabled:opacity-50">
          {en ? 'Use company recruitment message' : 'Insérer l’appel aux entreprises'}
        </button>
        <label className="block text-sm">{en ? 'Request message' : 'Message de demande'}<textarea className="field mt-1" rows={4} value={message} onChange={(event) => onMessage(event.target.value)} placeholder={en ? 'Hello, we would like to share an ArtisanConnect request...' : 'Bonjour, nous souhaitons partager une demande ArtisanConnect...'} /></label>
        <button type="button" disabled={busy || !message.trim()} onClick={() => void onRun(() => api.prepareGroupRequest(proposal.id, message), en ? 'Request prepared. Open the group and send it manually.' : 'Demande préparée. Ouvrez le groupe et envoyez-la manuellement.')} className="rounded-md bg-amber-700 px-4 py-2 text-sm text-white disabled:opacity-50">{en ? 'Confirm and prepare request' : 'Confirmer et préparer la demande'}</button>
      </div>}
      {proposal.status === 'request_prepared' && <div className="space-y-3 rounded-md bg-amber-50 p-4">
        <p className="whitespace-pre-wrap text-sm">{proposal.requestMessage}</p>
        <div className="flex flex-wrap gap-3">
          {proposal.platform === 'whatsapp' || proposal.platform === 'linkedin'
            ? <button type="button" disabled={busy} onClick={() => void onRun(() => api.sendGroupRequest(proposal.id), en ? 'Request sent through the official platform.' : 'Demande envoyée via la plateforme officielle.')} className="rounded-md bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-50">{en ? 'Send approved request' : 'Envoyer la demande approuvée'}</button>
            : <><a href={proposal.url} target="_blank" rel="noreferrer" className="rounded-md bg-green-700 px-4 py-2 text-sm text-white">{en ? 'Open group to send manually' : 'Ouvrir le groupe pour envoyer manuellement'}</a><button type="button" disabled={busy} onClick={() => void onRun(() => api.markGroupRequestSent(proposal.id), en ? 'Request marked as sent.' : 'Demande marquée comme envoyée.')} className="rounded-md border border-stone-300 px-4 py-2 text-sm disabled:opacity-50">{en ? 'Mark as sent' : 'Marquer comme envoyée'}</button></>}
        </div>
      </div>}
      {proposal.status === 'request_sent' && <p className="text-sm text-green-800">{en ? 'The administrator marked this request as sent.' : 'L’administrateur a marqué cette demande comme envoyée.'}</p>}
      {proposal.reviewNotes && <p className="text-sm text-stone-600">{en ? 'Notes' : 'Notes'} : {proposal.reviewNotes}</p>}
    </article>
  );
}
