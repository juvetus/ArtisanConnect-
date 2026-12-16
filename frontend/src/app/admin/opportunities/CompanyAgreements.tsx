'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import { CompanyDisclosures } from './CompanyDisclosures';
import { CompanyContracts } from './CompanyContracts';

export function CompanyAgreements({ prospectId }: { prospectId: string }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ agreementReference: '', termsVersion: '', signedOn: '', rate: '12', confirmed: false });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data, error: loadError, mutate } = useSWR(open ? ['company-agreements', prospectId] : null, () => api.companyAgreements(prospectId));
  const active = data?.find((agreement) => !agreement.revokedAt);

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await run(); await mutate(); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); }
    finally { setBusy(false); }
  }

  return <div className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <button type="button" className="font-medium text-amber-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>
      {en ? 'Signed agreements' : 'Accords signés'}
    </button>
    {open && <>
      <p className="text-stone-600">{en ? 'Record an agreement signed outside the platform after checking it. The document is not stored here. This does not grant access or create an invoice.' : 'Enregistrez un accord signé hors plateforme après vérification. Le document n’est pas stocké ici. Cela ne donne pas accès aux avis et ne crée aucune facture.'}</p>
      {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError?.message}</p>}
      {!data && !loadError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
      {data && data.map((agreement) => <div key={agreement.id} className="space-y-1 rounded bg-stone-50 p-3">
        <p><strong>{agreement.revokedAt ? (en ? 'Revoked' : 'Révoqué') : (en ? 'Active' : 'Actif')}</strong> — {agreement.agreementReference}</p>
        <p>{en ? 'Terms version' : 'Version des conditions'} : {agreement.termsVersion} · {en ? 'Signed on' : 'Signé le'} : {agreement.signedOn}</p>
        <p>{en ? 'Total commission on amount excluding tax' : 'Commission totale sur le montant HT'} : {(agreement.commissionBasisPoints / 100).toFixed(2)} %</p>
        <p>{en ? 'Recorded by administrator' : 'Vérifié par l’administrateur'} : {agreement.verifiedById} · {new Date(agreement.verifiedAt).toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR')}</p>
        {agreement.revokedAt && <p>{en ? 'Revocation reason' : 'Motif de révocation'} : {agreement.revocationReason} · {agreement.revokedById} · {new Date(agreement.revokedAt).toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR')}</p>}
        <CompanyDisclosures agreementId={agreement.id} prospectId={prospectId} agreementRevoked={Boolean(agreement.revokedAt)} />
        <CompanyContracts agreementId={agreement.id} prospectId={prospectId} agreementRevoked={Boolean(agreement.revokedAt)} />
      </div>)}
      {data && active && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        void action(async () => { await api.revokeCompanyAgreement(prospectId, active.id, reason); setReason(''); });
      }}>
        <label className="block">{en ? 'Reason for revocation' : 'Motif de révocation'}<input required maxLength={1000} className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <button disabled={busy} className="text-red-700 underline disabled:opacity-50">{en ? 'Revoke agreement' : 'Révoquer l’accord'}</button>
      </form>}
      {data && !active && <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        void action(async () => {
          await api.createCompanyAgreement(prospectId, {
            agreementReference: form.agreementReference, termsVersion: form.termsVersion, signedOn: form.signedOn,
            commissionBasisPoints: Math.round(Number(form.rate) * 100), confirmed: form.confirmed,
          });
          setForm({ agreementReference: '', termsVersion: '', signedOn: '', rate: '12', confirmed: false });
        });
      }}>
        <label className="block">{en ? 'Signed document reference or storage location' : 'Référence ou emplacement du document signé'}<input required maxLength={200} className="field mt-1" value={form.agreementReference} onChange={(e) => setForm({ ...form, agreementReference: e.target.value })} /></label>
        <label className="block">{en ? 'Terms version' : 'Version des conditions'}<input required maxLength={100} className="field mt-1" value={form.termsVersion} onChange={(e) => setForm({ ...form, termsVersion: e.target.value })} /></label>
        <label className="block">{en ? 'Date signed' : 'Date de signature'}<input required type="date" max={new Date().toISOString().slice(0, 10)} className="field mt-1" value={form.signedOn} onChange={(e) => setForm({ ...form, signedOn: e.target.value })} /></label>
        <label className="block">{en ? 'Total commission on amount excluding tax (%)' : 'Commission totale sur le montant HT (%)'}<input required type="number" min="0" max="100" step="0.01" className="field mt-1" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></label>
        <p className="text-stone-600">{en ? 'The division between parties remains to be agreed.' : 'La répartition entre les parties reste à définir.'}</p>
        <label className="flex items-start gap-2"><input required type="checkbox" checked={form.confirmed} onChange={(e) => setForm({ ...form, confirmed: e.target.checked })} />{en ? 'I verified the signed agreement and its conditions.' : 'J’ai vérifié l’accord signé et ses conditions.'}</label>
        <button disabled={busy || !form.confirmed} className="rounded-md bg-amber-700 px-4 py-2 text-white disabled:opacity-50">{en ? 'Record verification' : 'Enregistrer la vérification'}</button>
      </form>}
    </>}
  </div>;
}
