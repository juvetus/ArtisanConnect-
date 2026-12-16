'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';

export function FollowOpportunity({ userId, opportunityId, en }: { userId: string; opportunityId: string; en: boolean }) {
  const [prospectId, setProspectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { data: companies, error: companiesError } = useSWR(['my-companies', userId], api.myCompanies, { refreshInterval: 30000 });
  const { data: followed, error: followedError, mutate } = useSWR(['company-followed-opportunities', userId], api.myFollowedOpportunities, { refreshInterval: 30000 });
  const alreadyFollowed = followed?.some((item) => item.prospectId === prospectId && item.opportunityId === opportunityId);
  return <form className="space-y-3 rounded-lg border border-stone-200 bg-white p-5" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api.followOpportunityForCompany(prospectId, opportunityId);
      setNotice(en ? 'This notice is now followed for the selected company.' : 'Cet avis est maintenant suivi pour l’entreprise sélectionnée.');
      await mutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Could not follow this notice.' : 'Impossible de suivre cet avis.'));
    } finally { setBusy(false); }
  }}>
    <h2 className="text-xl font-semibold">{en ? 'Follow this notice' : 'Suivre cet avis'}</h2>
    <p className="text-sm text-stone-600">{en ? 'You need individual authorization for the selected company. Following a notice is not an application or a contract.' : 'Une autorisation individuelle est nécessaire pour l’entreprise sélectionnée. Suivre un avis ne constitue ni une candidature ni un contrat.'}</p>
    {(companiesError || followedError || error) && <p role="alert" className="text-red-700">{error || companiesError?.message || followedError?.message}</p>}
    {notice && <p role="status" className="text-green-700">{notice}</p>}
    {!companiesError && !followedError && companies && followed && <>
      <label className="block text-sm">{en ? 'Company' : 'Entreprise'}
        <select required className="field mt-1" value={prospectId} onChange={(event) => { setProspectId(event.target.value); setNotice(''); setError(''); }}>
          <option value="">{en ? 'Select a company' : 'Sélectionner une entreprise'}</option>
          {companies.map((company) => <option key={company.prospectId} value={company.prospectId}>{company.companyName}</option>)}
        </select>
      </label>
      {companies.length === 0 && <p className="text-sm text-stone-600">{en ? 'No active company affiliation.' : 'Aucun rattachement entreprise actif.'}</p>}
      {alreadyFollowed && <p className="text-sm text-stone-600">{en ? 'Already followed for this company.' : 'Avis déjà suivi pour cette entreprise.'}</p>}
      <button disabled={busy || !prospectId || alreadyFollowed} className="rounded-md bg-amber-700 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? (en ? 'Saving…' : 'Enregistrement…') : (en ? 'Follow notice' : 'Suivre l’avis')}</button>
    </>}
    {(!companies || !followed) && !companiesError && !followedError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
  </form>;
}
