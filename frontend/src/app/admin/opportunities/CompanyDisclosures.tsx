'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import type { User } from '@/lib/types';

export function CompanyDisclosures({ agreementId, prospectId, agreementRevoked }: { agreementId: string; prospectId: string; agreementRevoked: boolean }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recipients, setRecipients] = useState<Pick<User, 'id' | 'name' | 'email' | 'role'>[]>([]);
  const [searched, setSearched] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [opportunityId, setOpportunityId] = useState('');
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: disclosures, error: listError, mutate } = useSWR(open ? ['opportunity-disclosures', agreementId] : null, () => api.opportunityDisclosures(agreementId));
  const { data: matches, error: matchesError } = useSWR(open && !agreementRevoked ? ['company-opportunity-matches', prospectId] : null, () => api.companyOpportunityMatches(prospectId));

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await run(); await mutate(); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); }
    finally { setBusy(false); }
  }

  return <div className="space-y-3 rounded border border-stone-300 bg-white p-3">
    <button type="button" className="text-amber-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>{en ? 'Individual disclosure permissions' : 'Autorisations individuelles de dévoilement'}</button>
    {open && <>
      <p className="font-medium text-amber-900">{en ? 'Access depends on whether disclosure control is enabled. Revoking the agreement or this record removes access granted by this record.' : 'L’accès dépend de l’activation du contrôle des dévoilements. Révoquer l’accord ou cet enregistrement supprime l’accès accordé par celui-ci.'}</p>
      {(error || listError || matchesError) && <p role="alert" className="text-red-700">{error || listError?.message || matchesError?.message}</p>}
      {!agreementRevoked && <>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          void action(async () => { const result = await api.disclosureRecipients(agreementId, query); setRecipients(result); setRecipientId(''); setSearched(true); });
        }}>
          <label className="flex-1">{en ? 'Find an artisan, client or linked company representative' : 'Chercher un artisan, client ou représentant d’entreprise rattaché'}<input required minLength={2} maxLength={100} className="field mt-1" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <button disabled={busy} className="rounded border px-3 py-2 disabled:opacity-50">{en ? 'Search' : 'Rechercher'}</button>
        </form>
        {searched && <p className="text-stone-600">{recipients.length ? (en ? 'Up to 20 results. Refine the search if needed.' : '20 résultats maximum. Affinez la recherche si nécessaire.') : (en ? 'No matching active recipient.' : 'Aucun destinataire actif trouvé.')}</p>}
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          void action(async () => { await api.createOpportunityDisclosure(agreementId, opportunityId, recipientId); setOpportunityId(''); setRecipientId(''); });
        }}>
          <label className="block">{en ? 'Recipient' : 'Destinataire'}<select required className="field mt-1" value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
            <option value="">{en ? 'Choose a recipient' : 'Choisir un destinataire'}</option>
            {recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.name || recipient.email} — {recipient.email} ({recipient.role})</option>)}
          </select></label>
          <label className="block">{en ? 'Matching active notice' : 'Avis actif correspondant'}<select required className="field mt-1" value={opportunityId} onChange={(e) => setOpportunityId(e.target.value)}>
            <option value="">{en ? 'Choose a notice' : 'Choisir un avis'}</option>
            {matches?.map(({ notice }) => <option key={notice.id} value={notice.id}>{notice.title} — {notice.organization}</option>)}
          </select></label>
          {matches && !matches.length && <p>{en ? 'No active matching notices.' : 'Aucun avis actif correspondant.'}</p>}
          <button disabled={busy || !recipientId || !opportunityId} className="rounded bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Record permission' : 'Enregistrer l’autorisation'}</button>
        </form>
      </>}
      {disclosures?.map((item) => <div key={item.id} className="space-y-1 border-t pt-2">
        <p>{item.revokedAt ? (en ? 'Withdrawn' : 'Retirée') : agreementRevoked ? (en ? 'Agreement revoked' : 'Accord révoqué') : (en ? 'Recorded' : 'Enregistrée')} — {en ? 'Recipient' : 'Destinataire'} : {item.recipient.name || item.recipient.email} ({item.recipient.email}) · {en ? 'Notice' : 'Avis'} : {item.notice.title}</p>
        <p>{en ? 'Recorded by' : 'Enregistrée par'} : {item.createdById} · {new Date(item.createdAt).toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR')}</p>
        {item.revokedAt ? <p>{en ? 'Reason' : 'Motif'} : {item.revocationReason} · {item.revokedById}</p> : <>
          <button type="button" disabled={busy} className="text-red-700 underline" onClick={() => { setSelected(item.id); setReason(''); }}>{en ? 'Withdraw' : 'Retirer'}</button>
          {selected === item.id && <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            void action(async () => { await api.revokeOpportunityDisclosure(agreementId, item.id, reason); setSelected(''); setReason(''); });
          }}>
            <label className="block">{en ? 'Reason' : 'Motif'}<input required maxLength={1000} className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <button disabled={busy} className="text-red-700 underline">{en ? 'Confirm withdrawal' : 'Confirmer le retrait'}</button>
          </form>}
        </>}
      </div>)}
    </>}
  </div>;
}
