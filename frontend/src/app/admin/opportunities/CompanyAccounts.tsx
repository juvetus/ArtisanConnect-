'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import type { User } from '@/lib/types';

export function CompanyAccounts({ prospectId }: { prospectId: string }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState<Pick<User, 'id' | 'name' | 'email' | 'role'>[]>([]);
  const [searched, setSearched] = useState(false);
  const [userId, setUserId] = useState('');
  const [reference, setReference] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data, error: loadError, mutate } = useSWR(open ? ['company-accounts', prospectId] : null, () => api.companyAccounts(prospectId));

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await run(); await mutate(); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); }
    finally { setBusy(false); }
  }

  return <div className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <button type="button" className="font-medium text-amber-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>{en ? 'Company representatives' : 'Représentants de l’entreprise'}</button>
    {open && <>
      <p className="text-stone-600">{en ? 'Link only a verified account after checking the representative’s authority. Multiple representatives may be linked. Linking alone does not grant access to tender details.' : 'Rattachez uniquement un compte vérifié après avoir contrôlé l’habilitation du représentant. Plusieurs représentants peuvent être rattachés. Le rattachement seul ne donne pas accès aux détails des avis.'}</p>
      {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError?.message}</p>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        void action(async () => { const result = await api.companyAccountCandidates(prospectId, query); setCandidates(result); setUserId(''); setSearched(true); });
      }}>
        <label className="flex-1">{en ? 'Find a verified company account' : 'Chercher un compte entreprise vérifié'}<input required minLength={2} maxLength={100} className="field mt-1" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <button disabled={busy} className="rounded border px-3 py-2 disabled:opacity-50">{en ? 'Search' : 'Rechercher'}</button>
      </form>
      {searched && <p className="text-stone-600">{candidates.length ? (en ? 'Up to 20 results; refine the search if needed.' : '20 résultats maximum ; affinez la recherche si nécessaire.') : (en ? 'No verified company account found.' : 'Aucun compte entreprise vérifié trouvé.')}</p>}
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        void action(async () => { await api.linkCompanyAccount(prospectId, userId, reference); setUserId(''); setReference(''); setConfirmed(false); });
      }}>
        <label className="block">{en ? 'Representative' : 'Représentant'}<select required className="field mt-1" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">{en ? 'Choose an account' : 'Choisir un compte'}</option>
          {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name || candidate.email} — {candidate.email}</option>)}
        </select></label>
        <label className="block">{en ? 'Reference for authority verification' : 'Référence de vérification de l’habilitation'}<input required maxLength={200} className="field mt-1" value={reference} onChange={(e) => setReference(e.target.value)} /></label>
        <label className="flex items-start gap-2"><input required type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{en ? 'I verified this person may represent the company.' : 'J’ai vérifié que cette personne peut représenter l’entreprise.'}</label>
        <button disabled={busy || !userId || !confirmed} className="rounded bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Link representative' : 'Rattacher le représentant'}</button>
      </form>
      {data?.map((link) => <div key={link.id} className="space-y-2 border-t pt-3">
        <p><strong>{link.revokedAt ? (en ? 'Withdrawn' : 'Retiré') : (en ? 'Linked' : 'Rattaché')}</strong> — {link.account.name || link.account.email} ({link.account.email})</p>
        <p>{en ? 'Evidence' : 'Référence'} : {link.evidenceReference} · {en ? 'Checked by' : 'Vérifié par'} : {link.verifiedById} · {new Date(link.verifiedAt).toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR')}</p>
        {link.revokedAt ? <p>{en ? 'Reason' : 'Motif'} : {link.revocationReason} · {link.revokedById}</p> : <>
          <button type="button" disabled={busy} className="text-red-700 underline" onClick={() => { setSelected(link.id); setReason(''); }}>{en ? 'Withdraw link' : 'Retirer le rattachement'}</button>
          {selected === link.id && <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            void action(async () => { await api.revokeCompanyAccount(prospectId, link.id, reason); setSelected(''); setReason(''); });
          }}>
            <label className="block">{en ? 'Reason' : 'Motif'}<input required maxLength={1000} className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <button disabled={busy} className="text-red-700 underline">{en ? 'Confirm withdrawal' : 'Confirmer le retrait'}</button>
          </form>}
        </>}
      </div>)}
    </>}
  </div>;
}
