'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { ArtisanSourceLeads } from './ArtisanSourceLeads';
import { ProspectingWhatsAppInbox } from './ProspectingWhatsAppInbox';

type Prospect = Awaited<ReturnType<typeof api.getArtisanProspects>>[number];

export default function AdminArtisanProspectsPage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  const en = language === 'en';
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const { data: prospects, error, mutate } = useSWR(
    user?.role === 'admin' ? 'admin-artisan-prospects' : null,
    api.getArtisanProspects,
  );

  useEffect(() => {
    if (ready && user?.role !== 'admin') router.replace('/');
  }, [ready, user, router]);

  async function decide(prospect: Prospect, decision: 'invite' | 'reject') {
    if (decision === 'invite' && !window.confirm(en
      ? `Approve ${prospect.name} and send the invitation email${prospect.whatsappOptIn ? ' and WhatsApp message' : ''}?`
      : `Valider ${prospect.name} et envoyer l’invitation par email${prospect.whatsappOptIn ? ' et WhatsApp' : ''} ?`)) return;
    setBusyId(prospect.id);
    setNotice('');
    try {
      const result = await api.decideArtisanProspect(prospect.id, decision);
      if (decision === 'invite') {
        const whatsappText = prospect.whatsappOptIn
          ? result.delivery?.whatsapp
            ? (en ? ' WhatsApp was sent too.' : ' WhatsApp a également été envoyé.')
            : result.delivery?.whatsappErrorCode === 'DISABLED'
              ? (en ? ' WhatsApp is disabled; the email was sent.' : ' WhatsApp est désactivé ; l’email a été envoyé.')
              : (en ? ' The email was sent, but WhatsApp delivery failed.' : ' L’email a été envoyé, mais WhatsApp a échoué.')
          : '';
        setNotice((en ? `Invitation sent to ${prospect.email}.` : `Invitation envoyée à ${prospect.email}.`) + whatsappText);
      } else {
        setNotice(en ? 'Application rejected.' : 'Candidature refusée.');
      }
      await mutate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : (en ? 'Could not update this application.' : 'Impossible de traiter cette candidature.'));
    } finally {
      setBusyId(null);
    }
  }

  if (!ready) return <p>{en ? 'Loading…' : 'Chargement…'}</p>;
  if (user?.role !== 'admin') return <p>{en ? 'Administrator access required.' : 'Accès administrateur requis.'}</p>;

  const statusLabels = {
    pending: en ? 'Awaiting review' : 'À examiner',
    invited: en ? 'Invitation sent' : 'Invitation envoyée',
    rejected: en ? 'Rejected' : 'Refusée',
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">{en ? 'Artisan recruitment applications' : 'Candidatures artisans'}</h1>
        <p className="mt-2 text-stone-600">
          {en ? 'Review submitted details. An invitation is sent only after you approve an application.' : 'Examinez les informations reçues. L’invitation ne part qu’après votre validation.'}
        </p>
      </header>
      {(error || notice) && <p role={error ? 'alert' : 'status'} className={`rounded-md p-4 ${error ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>{notice || error?.message}</p>}
      <details className="rounded-lg border border-stone-200 bg-white p-5">
        <summary className="cursor-pointer text-xl font-semibold">{en ? 'WhatsApp replies to review' : 'Réponses WhatsApp à examiner'}</summary>
        <div className="mt-4"><ProspectingWhatsAppInbox en={en} /></div>
      </details>
      <details className="rounded-lg border border-stone-200 bg-white p-5">
        <summary className="cursor-pointer text-xl font-semibold">{en ? 'Prospecting sources' : 'Sources de prospection'}</summary>
        <div className="mt-4"><ArtisanSourceLeads en={en} /></div>
      </details>
      {!prospects?.length && <p className="rounded-lg border border-stone-200 bg-stone-50 p-5 text-stone-600">{en ? 'No applications yet.' : 'Aucune candidature pour le moment.'}</p>}
      <section className="space-y-4">
        {prospects?.map((prospect) => (
          <article key={prospect.id} className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{prospect.name}</h2>
                <p className="text-stone-700">{prospect.trade} · {prospect.region}</p>
              </div>
              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{statusLabels[prospect.status]}</span>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p>{en ? 'Email' : 'Email'}: <a className="underline" href={`mailto:${prospect.email}`}>{prospect.email}</a></p>
              <p>{en ? 'WhatsApp consent' : 'Accord WhatsApp'}: {prospect.whatsappOptIn ? (en ? 'Yes' : 'Oui') : (en ? 'No' : 'Non')}</p>
              {prospect.whatsappOptIn && prospect.phone && <p>{en ? 'WhatsApp number' : 'Numéro WhatsApp'}: {prospect.phone}</p>}
              <p>{en ? 'Email consent recorded' : 'Accord email enregistré'}: {new Date(prospect.emailConsentAt).toLocaleString()}</p>
            </div>
            <div className="rounded-md bg-stone-50 p-3 text-sm">
              <p className="font-medium">{en ? 'Source group' : 'Groupe source'}: {prospect.sourceGroupName}</p>
              <a className="text-amber-800 underline" href={prospect.sourceGroupUrl} target="_blank" rel="noreferrer">{en ? 'Open group' : 'Ouvrir le groupe'}</a>
            </div>
            <p className="text-xs text-stone-500">{en ? 'Received' : 'Reçue'}: {new Date(prospect.createdAt).toLocaleString()}</p>
            {prospect.status === 'pending' && (
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busyId === prospect.id} onClick={() => void decide(prospect, 'invite')} className="rounded-md bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-50">
                  {en ? 'Approve and send invitation' : 'Valider et envoyer l’invitation'}
                </button>
                <button type="button" disabled={busyId === prospect.id} onClick={() => void decide(prospect, 'reject')} className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-50">
                  {en ? 'Reject' : 'Refuser'}
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
