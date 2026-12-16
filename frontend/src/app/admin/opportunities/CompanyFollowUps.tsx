'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import type { CompanyFollowUp, CompanyFollowUpEventType } from '@/lib/opportunities';

function EventForm({ followUp, busy, onAdd, en }: {
  followUp: CompanyFollowUp;
  busy: boolean;
  onAdd: (id: string, type: CompanyFollowUpEventType, details: string) => Promise<boolean>;
  en: boolean;
}) {
  const [type, setType] = useState<CompanyFollowUpEventType>('note');
  const [details, setDetails] = useState('');
  return <form className="space-y-2" onSubmit={async (event) => {
    event.preventDefault();
    if (await onAdd(followUp.id, type, details)) setDetails('');
  }}>
    <label className="block">{en ? 'Reported event' : 'Événement rapporté'}
      <select className="field mt-1" value={type} onChange={(event) => setType(event.target.value as CompanyFollowUpEventType)}>
        <option value="note">{en ? 'Note' : 'Note'}</option>
        <option value="connection">{en ? 'Connection' : 'Mise en relation'}</option>
        <option value="application">{en ? 'Application' : 'Candidature'}</option>
        <option value="result">{en ? 'Result' : 'Résultat'}</option>
      </select>
    </label>
    <label className="block">{en ? 'Details and source of information' : 'Détails et source de l’information'}<textarea required maxLength={2000} className="field mt-1" value={details} onChange={(event) => setDetails(event.target.value)} /></label>
    <button disabled={busy} className="rounded border border-amber-700 px-3 py-1 text-amber-800 disabled:opacity-50">{en ? 'Add to history' : 'Ajouter à l’historique'}</button>
  </form>;
}

export function CompanyFollowUps({ prospectId }: { prospectId: string }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [noticeId, setNoticeId] = useState('');
  const [skip, setSkip] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data, error: loadError, mutate } = useSWR(open ? ['company-follow-ups', prospectId] : null, () => api.companyFollowUps(prospectId));
  const { data: notices, error: noticeError } = useSWR(open ? ['follow-up-admin-notices', skip] : null, () => api.opportunityAdminNotices(skip));
  const labels: Record<CompanyFollowUpEventType, string> = {
    note: 'Note', connection: en ? 'Connection' : 'Mise en relation',
    application: en ? 'Application' : 'Candidature', result: en ? 'Result' : 'Résultat',
  };
  const choices = notices?.items.filter((notice) => notice.status !== 'draft' && !data?.some((item) => item.opportunityId === notice.id)) ?? [];

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await run(); await mutate(); return true; }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); return false; }
    finally { setBusy(false); }
  }

  return <div className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <button type="button" className="font-medium text-amber-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>{en ? 'Tender follow-up' : 'Suivi des avis'}</button>
    {open && <>
      <p className="text-stone-600">{en ? 'Company declarations are shared with individually authorized representatives; internal events remain private. Neither proves an award or signed contract or creates a commission.' : 'Les déclarations entreprise sont partagées avec les représentants individuellement autorisés ; les événements internes restent privés. Ils ne prouvent ni attribution ni contrat signé et ne créent aucune commission.'}</p>
      {(error || loadError || noticeError) && <p role="alert" className="text-red-700">{error || loadError?.message || noticeError?.message}</p>}
      {!data && !loadError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
      {data && !data.length && <p>{en ? 'No followed notices yet.' : 'Aucun avis suivi pour le moment.'}</p>}
      {data?.map((followUp) => <div key={followUp.id} className="space-y-3 rounded bg-stone-50 p-3">
        <h4 className="font-semibold">{followUp.notice.title}</h4>
        <p className="text-stone-600">{en ? 'Started by' : 'Suivi ouvert par'} {followUp.createdById} · {new Date(followUp.createdAt).toLocaleString(en ? 'en-GB' : 'fr-FR')}</p>
        {!followUp.events.length && <p>{en ? 'No events recorded.' : 'Aucun événement enregistré.'}</p>}
        {followUp.events.map((event) => <div key={event.id} className="border-l-2 border-stone-300 pl-3">
          <p><strong>{labels[event.type]}</strong> · {event.origin === 'company' ? (en ? 'Company declaration, unverified' : 'Déclaration entreprise, non vérifiée') : (en ? 'Internal' : 'Interne')} · {new Date(event.createdAt).toLocaleString(en ? 'en-GB' : 'fr-FR')} · {event.createdById}</p>
          <p className="whitespace-pre-wrap">{event.details}</p>
        </div>)}
        <EventForm followUp={followUp} busy={busy} en={en} onAdd={(id, type, details) => action(() => api.addCompanyFollowUpEvent(prospectId, id, { type, details }))} />
      </div>)}
      {data && <form className="space-y-2" onSubmit={async (event) => {
        event.preventDefault();
        if (await action(() => api.createCompanyFollowUp(prospectId, noticeId))) setNoticeId('');
      }}>
        <label className="block">{en ? 'Follow a published or archived notice' : 'Suivre un avis publié ou archivé'}
          <select required className="field mt-1" value={noticeId} onChange={(event) => setNoticeId(event.target.value)}>
            <option value="">{en ? 'Select a notice' : 'Sélectionner un avis'}</option>
            {choices.map((notice) => <option key={notice.id} value={notice.id}>{notice.title} · {notice.organization} · {notice.reference}</option>)}
          </select>
        </label>
        {!notices && !noticeError && <p>{en ? 'Loading notices…' : 'Chargement des avis…'}</p>}
        {notices && !choices.length && <p className="text-stone-600">{en ? 'No available notice on this page.' : 'Aucun avis disponible sur cette page.'}</p>}
        {notices && <div className="flex items-center gap-3">
          <button type="button" disabled={skip === 0} onClick={() => { setNoticeId(''); setSkip(Math.max(0, skip - notices.take)); }} className="underline disabled:opacity-50">{en ? 'Previous' : 'Précédent'}</button>
          <span>{notices.total ? skip + 1 : 0}–{Math.min(skip + notices.take, notices.total)} / {notices.total}</span>
          <button type="button" disabled={skip + notices.take >= notices.total} onClick={() => { setNoticeId(''); setSkip(skip + notices.take); }} className="underline disabled:opacity-50">{en ? 'Next' : 'Suivant'}</button>
        </div>}
        <button disabled={busy || !noticeId || !choices.some((notice) => notice.id === noticeId)} className="rounded-md bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Start follow-up' : 'Ouvrir le suivi'}</button>
      </form>}
    </>}
  </div>;
}
