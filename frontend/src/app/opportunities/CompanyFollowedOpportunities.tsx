'use client';

import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import type { CompanyDeclarationType, MyFollowedOpportunity } from '@/lib/opportunities';

function FollowedNotice({ item, en, refresh }: { item: MyFollowedOpportunity; en: boolean; refresh: () => Promise<unknown> }) {
  const [type, setType] = useState<CompanyDeclarationType>('application');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const labels: Record<CompanyDeclarationType, string> = {
    connection: en ? 'Connection' : 'Mise en relation',
    application: en ? 'Application' : 'Candidature',
    result: en ? 'Result' : 'Résultat',
  };
  return <div className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <p>{item.companyName} — {item.expired ? <>{item.title} ({en ? 'Expired' : 'Expiré'})</> : <Link className="text-amber-800 underline" href={`/opportunities/${item.opportunityId}`}>{item.title}</Link>}</p>
    {item.declarations.map((declaration) => <div key={declaration.id} className="border-l-2 border-stone-300 pl-3">
      <p><strong>{labels[declaration.type]}</strong> · {en ? 'Unverified declaration' : 'Déclaration non vérifiée'} · {new Date(declaration.createdAt).toLocaleString(en ? 'en-GB' : 'fr-FR')} · {declaration.createdById}</p>
      <p className="whitespace-pre-wrap">{declaration.details}</p>
    </div>)}
    <form className="space-y-2" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError('');
      try {
        await api.declareCompanyFollowUp(item.prospectId, item.opportunityId, { type, details });
        setDetails('');
        try {
          await refresh();
        } catch {
          setError(en ? 'Declaration saved, but the history could not be refreshed.' : 'Déclaration enregistrée, mais impossible d’actualiser l’historique.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : (en ? 'Could not save declaration.' : 'Impossible d’enregistrer la déclaration.'));
      } finally { setBusy(false); }
    }}>
      <label className="block">{en ? 'Declaration' : 'Déclaration'}
        <select className="field mt-1" value={type} onChange={(event) => {
          const value = event.target.value;
          if (value === 'connection' || value === 'application' || value === 'result') setType(value);
        }}>
          <option value="connection">{labels.connection}</option>
          <option value="application">{en ? 'Application' : 'Candidature'}</option>
          <option value="result">{en ? 'Result' : 'Résultat'}</option>
        </select>
      </label>
      <label className="block">{en ? 'Details' : 'Détails'}<textarea required maxLength={2000} className="field mt-1" value={details} onChange={(event) => setDetails(event.target.value)} /></label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="rounded border border-amber-700 px-3 py-1 text-amber-800 disabled:opacity-50">{busy ? (en ? 'Saving…' : 'Enregistrement…') : (en ? 'Record declaration' : 'Enregistrer la déclaration')}</button>
    </form>
  </div>;
}

export function CompanyFollowedOpportunities({ userId, en }: { userId: string; en: boolean }) {
  const { data, error, mutate } = useSWR(['company-followed-opportunities', userId], api.myFollowedOpportunities, { refreshInterval: 30000 });
  return <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{en ? 'Followed notices' : 'Avis suivis'}</h2>
    <p className="text-sm text-stone-600">{en ? 'Follow-ups and declarations are shared with individually authorized representatives, including after the deadline for published notices. Declarations are unverified: they do not contact anyone, submit an application, prove an award or contract, or create a commission.' : 'Les suivis et déclarations sont partagés avec les représentants individuellement autorisés, même après l’échéance des avis publiés. Les déclarations ne sont pas vérifiées : elles ne contactent personne, ne déposent pas de candidature, ne prouvent ni attribution ni contrat et ne créent aucune commission.'}</p>
    {error && <p role="alert" className="text-red-700">{error.message}</p>}
    {!data && !error && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
    {!error && data?.length === 0 && <p className="text-sm text-stone-600">{en ? 'No followed notices available.' : 'Aucun avis suivi disponible.'}</p>}
    {!error && data?.map((item) => <FollowedNotice key={`${item.prospectId}-${item.opportunityId}`} item={item} en={en} refresh={mutate} />)}
  </section>;
}
