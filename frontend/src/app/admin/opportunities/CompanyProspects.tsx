'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { OpportunityTradePicker } from '@/components/OpportunityTradePicker';
import { ProspectingAdvice } from '@/components/ProspectingAdvice';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';
import type { CompanyOpportunityMatch } from '@/lib/opportunities';
import { CompanyAgreements } from './CompanyAgreements';
import { CompanyAccounts } from './CompanyAccounts';
import { CompanyFollowUps } from './CompanyFollowUps';
import { CompanyProspectEditor } from './CompanyProspectEditor';
import { CompanyDuplicateCheck } from './CompanyDuplicateCheck';
import { CompanyRegistry } from './CompanyRegistry';

export function CompanyProspects({ trades }: { trades: string[] }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [form, setForm] = useState({ name: '', sourceUrl: '', sourceObservedOn: '', activity: '', location: '', trades: [] as string[] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState('');
  const [matches, setMatches] = useState<CompanyOpportunityMatch[]>([]);
  const [query, setQuery] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [now] = useState(() => Date.now());
  const { data, error: loadError, mutate } = useSWR('company-prospects', api.companyProspects);

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError(''); setMessage('');
    try { await run(); await mutate(); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Action failed' : 'Action impossible')); }
    finally { setBusy(false); }
  }

  const dueCount = data?.filter((item) => item.contactReviewAt && new Date(item.contactReviewAt).getTime() <= now).length ?? 0;
  const filtered = data?.filter((item) => (!dueOnly || (item.contactReviewAt && new Date(item.contactReviewAt).getTime() <= now)) && `${item.name} ${item.activity} ${item.location}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) ?? [];
  const pageCount = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pageCount - 1);
  function selectProspect(id: string) {
    const index = data?.findIndex((item) => item.id === id) ?? -1;
    if (index < 0) return;
    setQuery(''); setDueOnly(false); setPage(Math.floor(index / 20));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const element = document.getElementById(`prospect-${id}`);
      if (element instanceof HTMLDetailsElement) element.open = true;
      element?.scrollIntoView();
    }));
  }

  return <section id="prospects-entreprises" className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{en ? 'Company prospects' : 'Prospects entreprises'}</h2>
    <p className="text-sm text-stone-600">{en ? 'Use this list for companies you found yourself in permitted sources. It is separate from voluntary requests; saving a prospect does not create an account or send a message.' : 'Utilisez cette liste pour les entreprises que vous avez trouvées vous-même dans des sources autorisées. Elle est distincte des demandes volontaires : enregistrer un prospect ne crée ni compte ni message.'}</p>
    <ol className="list-decimal space-y-1 rounded-md bg-stone-50 p-4 pl-9 text-sm text-stone-700">
      <li>{en ? 'Enter the company details and a public HTTPS source you are allowed to use. Check possible duplicates, then save.' : 'Renseignez la fiche et une source publique HTTPS que vous êtes autorisé à utiliser. Recherchez les doublons possibles, puis enregistrez.'}</li>
      <li>{en ? 'Review the source and company; optionally consult Topograph if configured. “Mark reviewed” records your decision, not a legal certification.' : 'Contrôlez la source et l’entreprise ; consultez éventuellement Topograph s’il est configuré. « Marquer vérifié » enregistre votre décision, sans certifier sa situation légale.'}</li>
      <li>{en ? 'After review, select “Find matching notices”. Check each suggestion against the original notice and its requirements.' : 'Après vérification, cliquez sur « Rechercher les avis correspondants ». Comparez chaque suggestion à l’avis d’origine et à ses conditions.'}</li>
    </ol>
    {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError?.message}</p>}
    {message && <p role="status" className="text-green-700">{message}</p>}
    {error && <button type="button" className="text-sm text-amber-800 underline" onClick={() => void action(async () => {})}>{en ? 'Refresh prospects' : 'Actualiser les fiches'}</button>}
    <details className="space-y-3 rounded-md border border-stone-200 p-3">
      <summary className="cursor-pointer font-semibold">{en ? 'Import CCIMA directory' : 'Importer la base CCIMA'}</summary>
      <p className="mt-3 text-sm text-stone-600">{en ? 'Import unverified directory entries only if you have permission to reuse them. Contacts are due for review after 12 months; they do not imply permission to send messages. Existing entries are not overwritten.' : 'Importez les fiches non vérifiées uniquement si vous disposez de l’autorisation de réutilisation. Les coordonnées sont à réexaminer après 12 mois ; elles ne constituent pas un accord de contact. Les fiches existantes ne sont pas écrasées.'}</p>
      <button type="button" disabled={busy} className="mt-3 rounded bg-amber-700 px-3 py-2 text-sm text-white disabled:opacity-50" onClick={() => {
        if (!window.confirm(en ? 'Confirm that CCIMA authorized extraction and reuse, including contacts? No messages will be sent.' : 'Confirmez-vous que la CCIMA a autorisé l’extraction et la réutilisation, coordonnées comprises ? Aucun message ne sera envoyé.')) return;
        void action(async () => {
          const result = await api.importCcimaCompanies();
          setPage(0); setQuery(''); setDueOnly(false);
          setMessage(en ? `${result.imported} imported, ${result.existing} already present, ${result.conflicts} source numbers changed; ${result.found} found.` : `${result.imported} importées, ${result.existing} déjà présentes, ${result.conflicts} numéros de source modifiés ; ${result.found} trouvées.`);
        });
      }}>{en ? 'Confirm and import' : 'Confirmer et importer'}</button>
    </details>
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      void action(async () => { await api.createCompanyProspect(form); setForm({ name: '', sourceUrl: '', sourceObservedOn: '', activity: '', location: '', trades: [] }); });
    }}>
      <label className="block text-sm">{en ? 'Company name' : 'Nom de l’entreprise'}<input required maxLength={200} className="field mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block text-sm">{en ? 'Public HTTPS source' : 'Source publique HTTPS'}<input required type="url" maxLength={2000} className="field mt-1" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value, sourceObservedOn: '' })} /></label>
      <label className="block text-sm">{en ? 'Declared source consultation date, if known (Cameroon time)' : 'Date déclarée de consultation de la source, si connue (heure du Cameroun)'}<input type="date" max={new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Douala' })} className="field mt-1" value={form.sourceObservedOn} onChange={(e) => setForm({ ...form, sourceObservedOn: e.target.value })} /></label>
      <label className="block text-sm">{en ? 'Activity' : 'Activité'}<textarea required maxLength={2000} className="field mt-1" value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value })} /></label>
      <label className="block text-sm">{en ? 'Location, if known' : 'Localisation, si connue'}<input maxLength={200} className="field mt-1" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
      <p className="text-xs text-stone-600">{en ? 'Select at least one trade. A shared trade is required for matching; an identical location is shown as an additional indicator. Contact details are not collected in this form.' : 'Choisissez au moins un métier. Un métier commun est nécessaire au rapprochement ; une localisation identique est indiquée comme indice supplémentaire. Ce formulaire ne collecte pas de coordonnées de contact.'}</p>
      <OpportunityTradePicker trades={trades} value={form.trades} onChange={(value) => setForm({ ...form, trades: value })} disabled={busy} />
      <CompanyDuplicateCheck name={form.name} sourceUrl={form.sourceUrl} en={en} onSelect={selectProspect} />
      <button disabled={busy || !form.trades.length} className="rounded-md bg-amber-700 px-4 py-2 text-sm text-white disabled:opacity-50">{en ? 'Save prospect' : 'Enregistrer le prospect'}</button>
    </form>
    {data?.length === 0 && <p className="text-sm text-stone-600">{en ? 'No company prospects yet. Add one using the form above.' : 'Aucun prospect pour le moment. Ajoutez-en un avec le formulaire ci-dessus.'}</p>}
    {data && data.length > 0 && <label className="block text-sm">{en ? 'Search companies' : 'Rechercher une entreprise'}<input className="field mt-1" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>}
    {data && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dueOnly} onChange={(event) => { setDueOnly(event.target.checked); setPage(0); }} />{en ? 'Contacts due for review' : 'Coordonnées à réexaminer'} ({dueCount})</label>}
    {data && data.length > 0 && !filtered.length && <p className="text-sm text-stone-600">{en ? 'No matching company.' : 'Aucune entreprise correspondante.'}</p>}
    {filtered.slice(currentPage * 20, currentPage * 20 + 20).map((item) => <details id={`prospect-${item.id}`} key={item.id} className="space-y-2 border-t border-stone-200 pt-4">
      <summary className="cursor-pointer font-semibold">{item.name} — {item.status === 'pending' ? (en ? 'Pending review' : 'À vérifier') : item.status === 'verified' ? (en ? 'Reviewed' : 'Vérifié') : (en ? 'Rejected' : 'Rejeté')}{item.contactReviewAt && new Date(item.contactReviewAt).getTime() <= now && <span className="text-red-700"> · {en ? 'Contact review due' : 'Coordonnées à réexaminer'}</span>}</summary>
      <p className="text-sm">{item.activity}{item.location ? ` · ${item.location}` : ''}</p>
      {item.ccimaRecordId != null && <div className="space-y-1 rounded bg-amber-50 p-3 text-sm">
        <p>{en ? 'CCIMA entry' : 'Fiche CCIMA'} #{item.ccimaRecordId} · {en ? 'Not legally verified; contact consent not established.' : 'Non vérifiée légalement ; accord de contact non établi.'}</p>
        {!item.trades.length && <p>{en ? 'Select trades before review and matching.' : 'Choisissez les métiers avant vérification et rapprochement.'}</p>}
        {item.contactName && <p>{en ? 'Representative' : 'Représentant'} : {item.contactName}</p>}
        {item.contactPhone && <p>{en ? 'Phone' : 'Téléphone'} : {item.contactPhone}</p>}
        {item.contactEmail && <p>Email : {item.contactEmail}</p>}
        {item.contactReviewAt && <p className={new Date(item.contactReviewAt).getTime() <= now ? 'font-semibold text-red-700' : ''}>{en ? 'Review contact retention by' : 'Réexaminer la conservation des coordonnées avant le'} {new Date(item.contactReviewAt).toLocaleDateString(en ? 'en-GB' : 'fr-FR')}{new Date(item.contactReviewAt).getTime() <= now ? (en ? ' — review due' : ' — réexamen dû') : ''}</p>}
        {item.contactClearedAt && <p>{en ? 'Imported contact details removed on' : 'Coordonnées importées supprimées le'} {new Date(item.contactClearedAt).toLocaleDateString(en ? 'en-GB' : 'fr-FR')}</p>}
        {(item.contactName || item.contactPhone || item.contactEmail) && <button type="button" disabled={busy} className="text-red-700 underline disabled:opacity-50" onClick={() => {
          if (!window.confirm(en ? 'Remove these imported contact details?' : 'Supprimer ces coordonnées importées ?')) return;
          void action(async () => { await api.clearCompanyContacts(item.id); setMessage(en ? 'Contact details removed.' : 'Coordonnées supprimées.'); });
        }}>{en ? 'Remove imported contact details' : 'Supprimer les coordonnées importées'}</button>}
      </div>}
      <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-amber-800 underline">{en ? 'View source' : 'Consulter la source'}</a>
      <p className="text-sm text-stone-600">{en ? 'Declared consultation date' : 'Date de consultation déclarée'} : {item.sourceObservedOn || (en ? 'Unknown' : 'Inconnue')}</p>
      <div className="flex flex-wrap gap-3 text-sm">
        {item.status === 'pending' && <>
          <button type="button" disabled={busy || (item.ccimaRecordId != null && !item.trades.length)} className="text-green-700 underline disabled:opacity-50" onClick={() => void action(() => api.reviewCompanyProspect(item.id, 'verified', item.revision))}>{en ? 'Mark reviewed' : 'Marquer vérifié'}</button>
          <button type="button" disabled={busy} className="text-red-700 underline" onClick={() => void action(() => api.reviewCompanyProspect(item.id, 'rejected', item.revision))}>{en ? 'Reject' : 'Rejeter'}</button>
        </>}
        {item.status === 'verified' && <button type="button" disabled={busy} className="text-amber-800 underline" onClick={() => void action(async () => { const result = await api.companyOpportunityMatches(item.id); setMatches(result); setSelected(item.id); })}>{en ? 'Find matching notices' : 'Rechercher les avis correspondants'}</button>}
      </div>
      {item.status === 'pending' && <CompanyDuplicateCheck name={item.name} sourceUrl={item.sourceUrl} excludeId={item.id} en={en} onSelect={selectProspect} />}
      <ProspectingAdvice key={`${item.id}-${item.revision}`} kind="company" id={item.id} en={en} onSelectDuplicate={selectProspect} />
      <CompanyRegistry prospectId={item.id} en={en} />
      <CompanyProspectEditor prospect={item} trades={trades} en={en} onUpdated={mutate} onSelect={selectProspect} />
      {selected === item.id && <div className="space-y-2 text-sm">
        <p>{en ? 'Suggestions require human review; they do not prove eligibility.' : 'Suggestions à vérifier : elles ne prouvent pas l’éligibilité.'}</p>
        {!matches.length && <p>{en ? 'No matching active notice.' : 'Aucun avis actif correspondant.'}</p>}
        {matches.map(({ notice, trades: matched, sameLocation }) => <p key={notice.id}><strong>{notice.title}</strong> — {en ? 'Matching trades' : 'Métiers communs'} : {matched.join(', ')}{sameLocation ? (en ? ' · Same location' : ' · Même localisation') : ''}</p>)}
      </div>}
      {item.status === 'verified' && <><CompanyAccounts prospectId={item.id} /><CompanyAgreements prospectId={item.id} /><CompanyFollowUps prospectId={item.id} /></>}
    </details>)}
    {filtered.length > 20 && <div className="flex items-center justify-between text-sm">
      <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded border px-3 py-2 disabled:opacity-40">{en ? 'Previous' : 'Précédent'}</button>
      <span>{currentPage + 1} / {pageCount} · {filtered.length} {en ? 'companies' : 'entreprises'}</span>
      <button type="button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)} className="rounded border px-3 py-2 disabled:opacity-40">{en ? 'Next' : 'Suivant'}</button>
    </div>}
  </section>;
}
