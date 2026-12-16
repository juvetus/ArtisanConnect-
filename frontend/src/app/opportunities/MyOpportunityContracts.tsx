'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import type { MyOpportunityContract } from '@/lib/opportunities';

function Contract({ contract, role, en, refresh }: { contract: MyOpportunityContract; role: 'company' | 'artisan'; en: boolean; refresh: () => Promise<unknown> }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: commission } = useSWR(contract.status === 'validated' ? ['my-opportunity-commission', contract.id] : null, () => api.myOpportunityCommission(contract.id));
  const confirmed = role === 'company' ? contract.companyConfirmedAt : contract.artisanConfirmedAt;
  const status = contract.invalidatedAt ? (en ? 'Platform validation cancelled' : 'Validation sur la plateforme annulée') : contract.status === 'validated' ? (en ? 'Validated' : 'Validé') : contract.status === 'rejected' ? (en ? 'Rejected' : 'Refusé') : (en ? 'Awaiting review' : 'En attente de vérification');
  return <div className="space-y-2 rounded border border-stone-200 p-3 text-sm">
    <p><strong>{contract.reference}</strong> · {status}</p>
    {contract.invalidatedAt && <p>{en ? 'Only the platform validation was cancelled; this does not cancel the external contract.' : 'Seule la validation sur la plateforme a été annulée ; cela n’annule pas le contrat externe.'}</p>}
    <p>{contract.noticeTitle} · {contract.companyName} · {contract.groupName || contract.artisanName || (en ? 'Artisan' : 'Artisan')}</p>
    <p>{en ? 'Amount excluding tax' : 'Montant HT'} : {contract.amountExcludingTax} {contract.currency}</p>
    {commission && <p>{en ? 'Commission' : 'Commission'} : {commission.totalAmount} {commission.currency} · {commission.basisPoints / 100}% · {commission.status}</p>}
    <p>{en ? 'Company confirmation' : 'Confirmation entreprise'} : {contract.companyConfirmedAt ? (en ? 'Recorded' : 'Enregistrée') : (en ? 'Pending' : 'En attente')} · {en ? 'Artisan / group confirmation' : 'Confirmation artisan / groupement'} : {contract.artisanConfirmedAt ? (en ? 'Recorded' : 'Enregistrée') : (en ? 'Pending' : 'En attente')}</p>
    {contract.status === 'pending' && !confirmed && <form className="space-y-2" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError('');
      try {
        await api.confirmOpportunityContract(contract.id);
        setChecked(false);
        try { await refresh(); }
        catch { setError(en ? 'Confirmation saved, but the list could not be refreshed.' : 'Confirmation enregistrée, mais impossible d’actualiser la liste.'); }
      } catch (err) {
        setError(err instanceof Error ? err.message : (en ? 'Confirmation failed.' : 'Confirmation impossible.'));
      } finally { setBusy(false); }
    }}>
      <label className="flex items-start gap-2"><input type="checkbox" required checked={checked} onChange={(event) => setChecked(event.target.checked)} />{en ? 'I confirm that my party has already signed this contract outside the platform.' : 'Je confirme que ma partie a déjà signé ce contrat hors plateforme.'}</label>
      <button disabled={busy || !checked} className="rounded border border-amber-700 px-3 py-1 text-amber-800 disabled:opacity-50">{en ? 'Confirm signature' : 'Confirmer la signature'}</button>
    </form>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}

export function MyOpportunityContracts({ userId, role, en }: { userId: string; role: 'company' | 'artisan'; en: boolean }) {
  const { data, error, mutate } = useSWR(['my-opportunity-contracts', userId], api.myOpportunityContracts, { refreshInterval: 30000 });
  return <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{en ? 'Contract follow-up' : 'Suivi des contrats'}</h2>
    <p className="text-sm text-stone-600">{en ? 'Confirm only a contract already signed outside the platform. Both parties must confirm before administrative verification. No commission is calculated or charged.' : 'Confirmez uniquement un contrat déjà signé hors plateforme. Les deux parties doivent confirmer avant la vérification administrative. Aucune commission n’est calculée ni facturée.'}</p>
    {error && <p role="alert" className="text-red-700">{error.message}</p>}
    {!data && !error && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
    {!error && data?.length === 0 && <p className="text-sm text-stone-600">{en ? 'No authorized contract available.' : 'Aucun contrat autorisé disponible.'}</p>}
    {!error && data?.map((contract) => <Contract key={contract.id} contract={contract} role={role} en={en} refresh={mutate} />)}
  </section>;
}
