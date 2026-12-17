'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

type Result = Awaited<ReturnType<typeof api.companyRegistryProfile>>;

export function CompanyRegistry({ prospectId, en }: { prospectId: string; en: boolean }) {
  const [results, setResults] = useState<{ id: string; legalName: string }[] | null>(null);
  const [profile, setProfile] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run<T>(task: () => Promise<T>, apply: (result: T) => void) {
    setBusy(true); setError('');
    try { apply(await task()); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Lookup failed' : 'Recherche impossible')); }
    finally { setBusy(false); }
  }

  return <div className="space-y-2 rounded bg-stone-50 p-3 text-sm">
    <p>{en ? 'Topograph uses Cameroon tax data (beta). Matches and tax status are clues, not legal certification or proof of authority. Results are not saved.' : 'Topograph utilise les données fiscales du Cameroun (bêta). Les résultats et le statut fiscal sont des indices, pas une certification légale ni une preuve de mandat. Les résultats ne sont pas conservés.'}</p>
    <button type="button" disabled={busy} className="text-amber-800 underline disabled:opacity-50" onClick={() => {
      if (!window.confirm(en ? 'Send this company name to Topograph? The search may be billed.' : 'Transmettre ce nom d’entreprise à Topograph ? La recherche peut être facturée.')) return;
      setResults(null); setProfile(null);
      void run(() => api.companyRegistrySearch(prospectId), setResults);
    }}>{en ? 'Search Topograph' : 'Rechercher dans Topograph'}</button>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {results && !results.length && <p>{en ? 'No result; this does not prove absence from the register.' : 'Aucun résultat ; cela ne prouve pas l’absence du registre.'}</p>}
    {results?.map((item) => <div key={item.id} className="flex flex-wrap gap-2">
      <span>{item.legalName} — {item.id}</span>
      <button type="button" disabled={busy} className="text-amber-800 underline disabled:opacity-50" onClick={() => {
        if (!window.confirm(en ? 'Request this company profile from Topograph? Charges may apply.' : 'Demander cette fiche à Topograph ? Cette opération peut être facturée.')) return;
        setProfile(null);
        void run(() => api.companyRegistryProfile(item.id), setProfile);
      }}>{en ? 'Check profile' : 'Contrôler la fiche'}</button>
    </div>)}
    {profile && <div>
      <p>{en ? 'Provider status' : 'État fournisseur'} : {profile.state}</p>
      {profile.company && <p>{profile.company.legalName} — {profile.company.id} · {en ? 'Tax status' : 'Statut fiscal'} : {profile.company.status || (profile.company.active === null ? (en ? 'unknown' : 'inconnu') : profile.company.active ? (en ? 'active' : 'actif') : (en ? 'inactive' : 'inactif'))}</p>}
      {profile.state !== 'succeeded' && profile.state !== 'failed' && <button type="button" disabled={busy} className="text-amber-800 underline disabled:opacity-50" onClick={() => void run(() => api.companyRegistryResult(profile.requestId), setProfile)}>{en ? 'Refresh result' : 'Actualiser le résultat'}</button>}
      {profile.state === 'failed' && <p role="alert">{en ? 'Provider could not complete the check.' : 'Le fournisseur n’a pas pu terminer le contrôle.'}</p>}
    </div>}
  </div>;
}
