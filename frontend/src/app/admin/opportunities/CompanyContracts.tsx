'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import type { OpportunityCommissionAllocation, OpportunityContract, OpportunityContractDuplicate } from '@/lib/opportunities';

function ContractDuplicateCheck({ prospectId, reference, en, onReplace }: { prospectId: string; reference: string; en: boolean; onReplace: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ items: OpportunityContractDuplicate[]; truncated: boolean } | null>(null);
  const [error, setError] = useState('');
  return <div className="space-y-2 rounded border border-stone-200 p-3">
    <button type="button" disabled={busy || !reference.trim()} className="text-amber-800 underline disabled:opacity-50" onClick={async () => {
      setBusy(true); setResult(null); setError('');
      try { setResult(await api.checkOpportunityContractDuplicates(prospectId, reference)); }
      catch (err) { setError(err instanceof Error ? err.message : (en ? 'Duplicate check failed.' : 'Vérification impossible.')); }
      finally { setBusy(false); }
    }}>{busy ? (en ? 'Checking…' : 'Vérification…') : (en ? 'Check for possible duplicates' : 'Rechercher les doublons possibles')}</button>
    <p className="text-stone-600">{en ? 'Checks the same reference for this company, ignoring case and surrounding spaces, across notices and agreements, including rejected dossiers. Review matches manually; other duplicates may exist.' : 'Recherche la même référence pour cette entreprise, sans tenir compte de la casse ni des espaces autour, sur tous les avis et accords, y compris les dossiers refusés. Vérifiez les résultats : d’autres doublons peuvent exister.'}</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {result && <>
      {result.items.length === 0 && <p role="status">{en ? 'No match found at the time of this check.' : 'Aucune correspondance trouvée au moment de la vérification.'}</p>}
      {result.items.map((item) => <div key={item.id} className="rounded bg-amber-50 p-2">
        <p><strong>{item.reference}</strong> · {item.invalidatedAt ? (en ? 'Validation cancelled' : 'Validation annulée') : item.status === 'validated' ? (en ? 'Validated' : 'Validé') : item.status === 'rejected' ? (en ? 'Rejected' : 'Refusé') : (en ? 'Pending' : 'En attente')}</p>
        <p>{item.noticeTitle} · {en ? 'Agreement' : 'Accord'} : {item.agreementReference} · {item.groupName || item.artisanName || (en ? 'Artisan' : 'Artisan')}</p>
        <p>{en ? 'Recorded' : 'Enregistré'} : {new Date(item.createdAt).toLocaleString(en ? 'en-GB' : 'fr-FR')}</p>
        {(item.invalidatedAt || item.status === 'rejected') && (item.replacedById
          ? <p>{en ? 'Already replaced by' : 'Déjà remplacé par'} : {item.replacedById}</p>
          : <button type="button" className="text-amber-800 underline" onClick={() => onReplace(item.id)}>{en ? 'Select as dossier to replace' : 'Sélectionner comme dossier à remplacer'}</button>)}
      </div>)}
      {result.truncated && <p className="text-amber-900">{en ? 'Only the first 20 matches are shown.' : 'Seules les 20 premières correspondances sont affichées.'}</p>}
    </>}
  </div>;
}

function ContractReview({ contract, en, busy, onReview, onInvalidate }: {
  contract: OpportunityContract;
  en: boolean;
  busy: boolean;
  onReview: (id: string, data: { decision: 'validate'; confirmed: true } | { decision: 'reject'; reason: string }) => Promise<boolean>;
  onInvalidate: (id: string, reason: string) => Promise<boolean>;
}) {
  const [verified, setVerified] = useState(false);
  const [reason, setReason] = useState('');
  const [invalidationReason, setInvalidationReason] = useState('');
  const [invalidationConfirmed, setInvalidationConfirmed] = useState(false);
  const [allocationJson, setAllocationJson] = useState('[]');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [correctedAmount, setCorrectedAmount] = useState('');
  const [commissionReason, setCommissionReason] = useState('');
  const { data: commission, mutate: refreshCommission } = useSWR(contract.status === 'validated' && !contract.invalidatedAt ? ['opportunity-commission', contract.id] : null, () => api.opportunityCommission(contract.id));
  const status = contract.invalidatedAt ? (en ? 'Validation cancelled' : 'Validation annulée') : contract.status === 'validated' ? (en ? 'Validated' : 'Validé') : contract.status === 'rejected' ? (en ? 'Rejected' : 'Refusé') : (en ? 'Pending' : 'En attente');
  return <div className="space-y-2 border-t pt-3">
    <p><strong>{contract.reference}</strong> · {status}</p>
    <p>{en ? 'Dossier ID' : 'Identifiant du dossier'} : {contract.id}</p>
    {contract.replacesContractId && <p>{en ? 'Replaces dossier' : 'Remplace le dossier'} : {contract.replacesContractId}</p>}
    {contract.replacedById && <p>{en ? 'Replaced by dossier' : 'Remplacé par le dossier'} : {contract.replacedById}</p>}
    <p>{contract.noticeTitle} · {contract.groupName || contract.artisanName || contract.artisanId} · {contract.amountExcludingTax} {contract.currency} HT</p>
    <p>{en ? 'Company confirmation' : 'Confirmation entreprise'} : {contract.companyConfirmedAt ? `${contract.companyConfirmedById} · ${new Date(contract.companyConfirmedAt).toLocaleString()}` : (en ? 'Pending' : 'En attente')}</p>
    <p>{en ? 'Artisan / group confirmation' : 'Confirmation artisan / groupement'} : {contract.artisanConfirmedAt ? `${contract.artisanId} · ${new Date(contract.artisanConfirmedAt).toLocaleString()}` : (en ? 'Pending' : 'En attente')}</p>
    {contract.reviewedAt && <p>{en ? 'Reviewed by' : 'Examiné par'} {contract.reviewedById} · {new Date(contract.reviewedAt).toLocaleString()} {contract.reviewReason && `· ${contract.reviewReason}`}</p>}
    {contract.invalidatedAt && <p>{en ? 'Validation cancelled by' : 'Validation annulée par'} {contract.invalidatedById} · {new Date(contract.invalidatedAt).toLocaleString()} · {contract.invalidationReason}</p>}
    {commission && <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-3">
      <p><strong>{en ? 'Commission' : 'Commission'}</strong> : {commission.totalAmount} {commission.currency} · {commission.basisPoints / 100}% · {commission.status}</p>
      {commission.allocations.length > 0 && <p>{en ? 'Allocation' : 'Répartition'} : {commission.allocations.map((item) => `${item.party}: ${item.amount}`).join(' / ')}</p>}
      {commission.status === 'paid' && <p>{en ? 'Paid' : 'Payée'} : {commission.paidAmount} {commission.currency} · {commission.paymentReference}</p>}
      {commission.status === 'disputed' && <p>{en ? 'Dispute' : 'Litige'} : {commission.disputeReason}</p>}
      {commission.status === 'calculated' && <div className="space-y-2">
        <label className="block">{en ? 'Allocation JSON' : 'Répartition JSON'}<textarea className="field mt-1" value={allocationJson} onChange={(event) => setAllocationJson(event.target.value)} /></label>
        <button type="button" disabled={busy} className="rounded border border-green-700 px-3 py-1 text-green-800 disabled:opacity-50" onClick={async () => {
          try {
            const allocations = JSON.parse(allocationJson) as OpportunityCommissionAllocation[];
            await api.validateOpportunityCommission(contract.id, allocations);
            await refreshCommission();
          } catch (error) { window.alert(error instanceof Error ? error.message : (en ? 'Invalid allocation.' : 'Répartition invalide.')); }
        }}>{en ? 'Validate commission' : 'Valider la commission'}</button>
      </div>}
      {commission.status === 'validated' && <div className="space-y-2">
        <label className="block">{en ? 'Payment reference' : 'Référence de paiement'}<input className="field mt-1" value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} /></label>
        <label className="block">{en ? 'Amount paid' : 'Montant payé'}<input className="field mt-1" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} /></label>
        <button type="button" disabled={busy} className="rounded border border-green-700 px-3 py-1 text-green-800 disabled:opacity-50" onClick={async () => {
          await api.payOpportunityCommission(contract.id, paymentAmount, paymentReference);
          await refreshCommission();
        }}>{en ? 'Record payment' : 'Enregistrer le paiement'}</button>
      </div>}
      {(commission.status === 'calculated' || commission.status === 'validated' || commission.status === 'disputed') && <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">{en ? 'Corrected amount / reason' : 'Montant corrigé / motif'}<input className="field mt-1" placeholder={en ? 'Amount' : 'Montant'} value={correctedAmount} onChange={(event) => setCorrectedAmount(event.target.value)} /></label>
        <input className="field mt-6" placeholder={en ? 'Reason' : 'Motif'} value={commissionReason} onChange={(event) => setCommissionReason(event.target.value)} />
        <button type="button" disabled={busy || !correctedAmount || !commissionReason} className="text-amber-800 underline disabled:opacity-50" onClick={async () => { await api.correctOpportunityCommission(contract.id, correctedAmount, commissionReason); await refreshCommission(); }}>{en ? 'Correct commission' : 'Corriger la commission'}</button>
        <button type="button" disabled={busy || !commissionReason} className="text-red-700 underline disabled:opacity-50" onClick={async () => { await api.disputeOpportunityCommission(contract.id, commissionReason); await refreshCommission(); }}>{en ? 'Open dispute' : 'Ouvrir un litige'}</button>
        <button type="button" disabled={busy || !commissionReason} className="text-red-700 underline disabled:opacity-50" onClick={async () => { await api.cancelOpportunityCommission(contract.id, commissionReason); await refreshCommission(); }}>{en ? 'Cancel commission' : 'Annuler la commission'}</button>
      </div>}
    </div>}
    {contract.status === 'validated' && !contract.invalidatedAt && <form className="space-y-2" onSubmit={async (event) => {
      event.preventDefault();
      if (await onInvalidate(contract.id, invalidationReason)) { setInvalidationReason(''); setInvalidationConfirmed(false); }
    }}>
      <label className="block">{en ? 'Reason for cancelling validation' : 'Motif d’annulation de la validation'}<input required maxLength={1000} className="field mt-1" value={invalidationReason} onChange={(event) => setInvalidationReason(event.target.value)} /></label>
      <label className="flex items-start gap-2"><input type="checkbox" required checked={invalidationConfirmed} onChange={(event) => setInvalidationConfirmed(event.target.checked)} />{en ? 'I understand this cancels only the platform validation, not the external contract.' : 'Je comprends que seule la validation sur la plateforme est annulée, pas le contrat externe.'}</label>
      <button disabled={busy || !invalidationConfirmed} className="text-red-700 underline disabled:opacity-50">{en ? 'Cancel platform validation' : 'Annuler la validation sur la plateforme'}</button>
    </form>}
    {contract.status === 'pending' && <>
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        void onReview(contract.id, { decision: 'validate', confirmed: true });
      }}>
        <label className="flex items-start gap-2"><input required type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />{en ? 'I verified the signed contract outside the platform.' : 'J’ai vérifié le contrat signé hors plateforme.'}</label>
        <button disabled={busy || !verified || !contract.companyConfirmedAt || !contract.artisanConfirmedAt} className="rounded border border-green-700 px-3 py-1 text-green-800 disabled:opacity-50">{en ? 'Validate after both confirmations' : 'Valider après les deux confirmations'}</button>
      </form>
      <form className="space-y-2" onSubmit={async (event) => {
        event.preventDefault();
        if (await onReview(contract.id, { decision: 'reject', reason })) setReason('');
      }}>
        <label className="block">{en ? 'Reason for rejection' : 'Motif de refus'}<input required maxLength={1000} className="field mt-1" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button disabled={busy} className="text-red-700 underline disabled:opacity-50">{en ? 'Reject dossier' : 'Refuser le dossier'}</button>
      </form>
    </>}
  </div>;
}

export function CompanyContracts({ prospectId, agreementId, agreementRevoked }: { prospectId: string; agreementId: string; agreementRevoked: boolean }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ followUpId: '', artisanId: '', groupId: '', reference: '', amountExcludingTax: '', currency: 'XAF', replacesContractId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: contracts, error: contractsError, mutate } = useSWR(open ? ['admin-contracts', prospectId, agreementId] : null, () => api.opportunityContracts(prospectId, agreementId));
  const { data: followUps, error: followUpsError } = useSWR(open && !agreementRevoked ? ['company-follow-ups', prospectId] : null, () => api.companyFollowUps(prospectId));
  const { data: disclosures, error: disclosuresError } = useSWR(open && !agreementRevoked ? ['opportunity-disclosures', agreementId] : null, () => api.opportunityDisclosures(agreementId));
  const { data: groups, error: groupsError } = useSWR(open && form.followUpId ? ['contract-groups', prospectId, form.followUpId] : null, () => api.opportunityContractGroups(prospectId, form.followUpId));
  const selectedFollowUp = followUps?.find((item) => item.id === form.followUpId);
  const artisans = disclosures?.filter((item) => !item.revokedAt && item.opportunityId === selectedFollowUp?.opportunityId && item.recipient.role === 'artisan') ?? [];
  const matchingGroups = groups?.filter((group) => group.ownerId === form.artisanId) ?? [];
  const loadError = contractsError || followUpsError || disclosuresError || groupsError;

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try {
      await run();
      try { await mutate(); }
      catch { setError(en ? 'Action saved, but the list could not be refreshed.' : 'Action enregistrée, mais impossible d’actualiser la liste.'); }
      return true;
    } catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); return false; }
    finally { setBusy(false); }
  }

  return <div className="space-y-3 rounded border border-stone-300 bg-white p-3">
    <button type="button" className="text-amber-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>{en ? 'Contract dossiers' : 'Dossiers de contrat'}</button>
    {open && <>
      <p className="text-stone-600">{en ? 'Record a contract signed outside the platform. Both parties confirm independently; validation requires an administrative check. For a group, verify the creator’s authority to represent it. No commission or payment is created. A rejected dossier or cancelled validation can be replaced; both parties must confirm the new dossier again.' : 'Enregistrez un contrat signé hors plateforme. Les deux parties confirment séparément ; la validation exige une vérification administrative. Pour un groupement, vérifiez l’habilitation de son créateur à le représenter. Aucune commission ni aucun paiement ne sont créés. Un dossier refusé ou dont la validation est annulée peut être remplacé ; les deux parties doivent confirmer à nouveau le nouveau dossier.'}</p>
      {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError?.message}</p>}
      {!contracts && !contractsError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
      {contracts?.map((contract) => <ContractReview key={contract.id} contract={contract} en={en} busy={busy} onReview={(id, data) => action(() => api.reviewOpportunityContract(prospectId, agreementId, id, data))} onInvalidate={(id, reason) => action(() => api.invalidateOpportunityContract(prospectId, agreementId, id, reason))} />)}
      {contracts && !contracts.length && <p>{en ? 'No dossiers yet.' : 'Aucun dossier pour le moment.'}</p>}
      {!agreementRevoked && <form className="space-y-2 border-t pt-3" onSubmit={async (event) => {
        event.preventDefault();
        const saved = await action(() => api.createOpportunityContract(prospectId, agreementId, { ...form, groupId: form.groupId || null, replacesContractId: form.replacesContractId.trim() || null }));
        if (saved) setForm({ followUpId: '', artisanId: '', groupId: '', reference: '', amountExcludingTax: '', currency: 'XAF', replacesContractId: '' });
      }}>
        <label className="block">{en ? 'Followed notice' : 'Avis suivi'}<select required className="field mt-1" value={form.followUpId} onChange={(event) => setForm({ ...form, followUpId: event.target.value, artisanId: '', groupId: '' })}>
          <option value="">{en ? 'Choose a notice' : 'Choisir un avis'}</option>
          {followUps?.filter((item) => item.notice.status === 'published').map((item) => <option key={item.id} value={item.id}>{item.notice.title}</option>)}
        </select></label>
        <label className="block">{en ? 'Individually authorized artisan or group creator' : 'Artisan ou créateur de groupement individuellement autorisé'}<select required className="field mt-1" value={form.artisanId} onChange={(event) => setForm({ ...form, artisanId: event.target.value, groupId: '' })}>
          <option value="">{en ? 'Choose an artisan' : 'Choisir un artisan'}</option>
          {artisans.map((item) => <option key={item.recipient.id} value={item.recipient.id}>{item.recipient.name || item.recipient.email} · {item.recipient.email}</option>)}
        </select></label>
        <label className="block">{en ? 'Group (optional)' : 'Groupement (facultatif)'}<select className="field mt-1" value={form.groupId} onChange={(event) => setForm({ ...form, groupId: event.target.value })}>
          <option value="">{en ? 'Individual artisan' : 'Artisan individuel'}</option>
          {matchingGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select></label>
        <label className="block">{en ? 'Contract reference' : 'Référence du contrat'}<input required maxLength={200} className="field mt-1" value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} /></label>
        <ContractDuplicateCheck key={`${prospectId}-${form.reference}`} prospectId={prospectId} reference={form.reference} en={en} onReplace={(id) => setForm((current) => ({ ...current, replacesContractId: id }))} />
        <label className="block">{en ? 'Dossier ID to replace (optional)' : 'Identifiant du dossier à remplacer (facultatif)'}<input pattern="[0-9a-fA-F-]{36}" className="field mt-1" value={form.replacesContractId} onChange={(event) => setForm({ ...form, replacesContractId: event.target.value })} /></label>
        <p className="text-stone-600">{en ? 'Select a rejected or cancelled dossier above, or enter its ID from its administrative history. The replacement can use a different reference, notice or active agreement.' : 'Sélectionnez ci-dessus un dossier refusé ou annulé, ou saisissez son identifiant depuis son historique administratif. Le remplacement peut utiliser une autre référence, un autre avis ou un autre accord actif.'}</p>
        <label className="block">{en ? 'Amount excluding tax (up to 2 decimals)' : 'Montant HT (2 décimales maximum)'}<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,2})?" className="field mt-1" value={form.amountExcludingTax} onChange={(event) => setForm({ ...form, amountExcludingTax: event.target.value })} /></label>
        <label className="block">{en ? 'Currency code' : 'Code devise'}<input required pattern="[A-Z]{3}" maxLength={3} className="field mt-1" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} /></label>
        <button disabled={busy || !form.followUpId || !form.artisanId} className="rounded bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Create dossier' : 'Créer le dossier'}</button>
      </form>}
    </>}
  </div>;
}
