'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { ProspectingAdvice } from '@/components/ProspectingAdvice';

export function ArtisanSourceLeads({ en }: { en: boolean }) {
  const { data, error, mutate } = useSWR('artisan-source-leads', api.artisanSourceLeads);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [query, setQuery] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [now] = useState(() => Date.now());
  const norm = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const due = (date: string | null) => date !== null && new Date(date).getTime() <= now;
  const filtered = data?.filter((item) => (!dueOnly || due(item.contactReviewAt)) && norm(`${item.name} ${item.location} ${item.activity}`).includes(norm(query))) ?? [];
  const dueCount = data?.filter((item) => due(item.contactReviewAt)).length ?? 0;

  async function run(action: () => Promise<void>) {
    setBusy(true); setNotice(''); setFailure('');
    try { await action(); await mutate(); }
    catch (err) { setFailure(err instanceof Error ? err.message : (en ? 'Action failed.' : 'Action impossible.')); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4">
    <p className="text-sm text-stone-700">{en ? 'Imported records are unverified and separate from voluntary applications. A listed contact does not imply consent to receive messages. No account or invitation is created.' : 'Ces fiches non vérifiées sont distinctes des candidatures volontaires. Des coordonnées publiées ne constituent pas un accord de contact. Aucun compte ni invitation ne sont créés.'}</p>
    <p className="text-sm text-stone-700">{en ? 'MINPMEESA entries are villages and coordinators, not individual artisans. Verify the source and possible duplicates before any action.' : 'Les fiches MINPMEESA concernent des villages et leurs coordinateurs, pas des artisans individuels. Vérifiez la source et les doublons possibles avant toute action.'}</p>
    {(failure || error) && <p role="alert" className="text-red-700">{failure || error?.message}</p>}
    {notice && <p role="status" className="text-green-700">{notice}</p>}
    <div className="flex flex-wrap gap-3">
      {(['sigemib', 'minpmeesa'] as const).map((source) => <button key={source} type="button" disabled={busy} className="rounded bg-amber-700 px-3 py-2 text-sm text-white disabled:opacity-50" onClick={() => {
        if (!window.confirm(en ? `Confirm authorization to extract and reuse ${source.toUpperCase()} data, including contacts? No message will be sent.` : `Confirmez-vous l’autorisation d’extraire et de réutiliser les données ${source.toUpperCase()}, coordonnées comprises ? Aucun message ne sera envoyé.`)) return;
        void run(async () => {
          const result = await api.importArtisanSource(source);
          setNotice(en ? `${result.found} found; ${result.imported} imported, ${result.existing} already present, ${result.conflicts} conflicts.` : `${result.found} trouvées ; ${result.imported} importées, ${result.existing} déjà présentes, ${result.conflicts} conflits.`);
        });
      }}>{en ? 'Import' : 'Importer'} {source.toUpperCase()}</button>)}
    </div>
    <label className="block text-sm">{en ? 'Search' : 'Rechercher'}<input className="field mt-1" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dueOnly} onChange={(event) => setDueOnly(event.target.checked)} />{en ? 'Records due for review' : 'Fiches à réexaminer'} ({dueCount})</label>
    {data && !filtered.length && <p className="text-sm text-stone-600">{en ? 'No matching record.' : 'Aucune fiche correspondante.'}</p>}
    {(['artisan', 'village'] as const).map((kind) => <div key={kind} className="space-y-2">
      <h3 className="font-semibold">{kind === 'artisan' ? (en ? 'SIGEMIB artisans' : 'Artisans SIGEMIB') : (en ? 'MINPMEESA village partners' : 'Villages partenaires MINPMEESA')}</h3>
      {filtered.filter((item) => item.kind === kind).map((item) => {
        const duplicate = data?.some((other) => other.id !== item.id && other.kind === item.kind && norm(other.name) === norm(item.name) && norm(other.location) === norm(item.location));
        return <details id={`artisan-source-${item.id}`} key={item.id} className="rounded border border-stone-200 p-3 text-sm">
          <summary className="cursor-pointer font-medium">{item.name} · {item.location}{due(item.contactReviewAt) && <span className="text-red-700"> · {en ? 'Review due' : 'Réexamen dû'}</span>}{duplicate && <span className="text-amber-800"> · {en ? 'Possible duplicate' : 'Doublon possible'}</span>}</summary>
          <div className="mt-2 space-y-1">
            <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-amber-800 underline">{en ? 'View original source' : 'Consulter la source originale'}</a>
            {item.activity && <p>{en ? 'Source description' : 'Description de la source'} : {item.activity}</p>}
            {item.contactName && <p>{en ? 'Coordinator' : 'Coordinateur'} : {item.contactName}</p>}
            {item.contactPhone && <p>{en ? 'Phone' : 'Téléphone'} : {item.contactPhone}</p>}
            {item.contactEmail && <p>Email : {item.contactEmail}</p>}
            {item.contactReviewAt && <p className={due(item.contactReviewAt) ? 'font-semibold text-red-700' : ''}>{en ? 'Review by' : 'Réexaminer avant le'} {new Date(item.contactReviewAt).toLocaleDateString(en ? 'en-GB' : 'fr-FR')}</p>}
            {item.contactClearedAt && <p>{en ? 'Contact details removed' : 'Coordonnées supprimées'} : {new Date(item.contactClearedAt).toLocaleDateString(en ? 'en-GB' : 'fr-FR')}</p>}
            <ProspectingAdvice kind="artisan" id={item.id} en={en} sourcePhone={item.contactPhone} onSelectDuplicate={(id) => {
              const element = document.getElementById(`artisan-source-${id}`);
              if (element instanceof HTMLDetailsElement) { element.open = true; element.scrollIntoView(); }
              else { setQuery(''); setDueOnly(false); requestAnimationFrame(() => { const target = document.getElementById(`artisan-source-${id}`); if (target instanceof HTMLDetailsElement) { target.open = true; target.scrollIntoView(); } }); }
            }} />
            {(item.contactName || item.contactPhone || item.contactEmail) && <button type="button" disabled={busy} className="text-red-700 underline disabled:opacity-50" onClick={() => {
              if (!window.confirm(en ? 'Remove these contact details?' : 'Supprimer ces coordonnées ?')) return;
              void run(async () => { await api.clearArtisanSourceContacts(item.id); setNotice(en ? 'Contact details removed.' : 'Coordonnées supprimées.'); });
            }}>{en ? 'Remove contact details' : 'Supprimer les coordonnées'}</button>}
          </div>
        </details>;
      })}
    </div>)}
  </section>;
}
