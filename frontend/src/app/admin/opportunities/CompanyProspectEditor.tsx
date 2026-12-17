'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { OpportunityTradePicker } from '@/components/OpportunityTradePicker';
import { api } from '@/lib/api';
import type { CompanyProspect, CompanyProspectDetails } from '@/lib/opportunities';
import { CompanyDuplicateCheck } from './CompanyDuplicateCheck';

export function CompanyProspectEditor({ prospect, trades, en, onUpdated, onSelect }: {
  prospect: CompanyProspect; trades: string[]; en: boolean; onUpdated: () => Promise<unknown>; onSelect?: (id: string) => void;
}) {
  const [form, setForm] = useState<(CompanyProspectDetails & { revision: number }) | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { data: history, error: historyError, mutate } = useSWR(open ? ['company-prospect-revisions', prospect.id] : null, () => api.companyProspectRevisions(prospect.id));
  const fields: { key: keyof CompanyProspectDetails; label: string }[] = [
    { key: 'name', label: en ? 'Name' : 'Nom' },
    { key: 'sourceUrl', label: en ? 'Source' : 'Source' },
    { key: 'sourceObservedOn', label: en ? 'Declared consultation date' : 'Date de consultation déclarée' },
    { key: 'activity', label: en ? 'Activity' : 'Activité' },
    { key: 'location', label: en ? 'Location' : 'Localisation' },
    { key: 'trades', label: en ? 'Trades' : 'Métiers' },
  ];
  const display = (value: string | string[] | null | undefined) => Array.isArray(value) ? value.join(', ') : value || '—';

  return <div className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <div className="flex flex-wrap gap-4">
      {prospect.status === 'pending' && !form && <button type="button" className="text-amber-800 underline" onClick={() => {
        setError(''); setNotice('');
        setForm({ name: prospect.name, sourceUrl: prospect.sourceUrl, sourceObservedOn: prospect.sourceObservedOn, activity: prospect.activity, location: prospect.location, trades: [...prospect.trades], revision: prospect.revision });
      }}>{en ? 'Correct prospect' : 'Corriger la fiche'}</button>}
      <button type="button" aria-expanded={open} className="text-amber-800 underline" onClick={() => setOpen(!open)}>{en ? 'Correction history' : 'Historique des corrections'}</button>
    </div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {notice && <p role="status" className="text-green-700">{notice}</p>}
    {form && <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError(''); setNotice('');
      try {
        await api.updateCompanyProspect(prospect.id, form);
        setForm(null);
        setNotice(en ? 'Correction saved.' : 'Correction enregistrée.');
        await Promise.all([onUpdated(), mutate()]);
      } catch (err) { setError(err instanceof Error ? err.message : (en ? 'Could not save changes.' : 'Enregistrement impossible.')); }
      finally { setBusy(false); }
    }}>
      <p className="text-stone-600">{en ? 'Changes are recorded before administrative review. If the record changed, cancel, refresh, and review it again.' : 'Les corrections sont enregistrées avant la validation administrative. Si la fiche a changé, annulez, actualisez et vérifiez-la à nouveau.'}</p>
      <label className="block">{en ? 'Company name' : 'Nom de l’entreprise'}<input required maxLength={200} className="field mt-1" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="block">{en ? 'Public HTTPS source' : 'Source publique HTTPS'}<input required type="url" maxLength={2000} className="field mt-1" value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value, sourceObservedOn: null })} /></label>
      <label className="block">{en ? 'Declared source consultation date, if known (Cameroon time)' : 'Date déclarée de consultation de la source, si connue (heure du Cameroun)'}<input type="date" max={new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Douala' })} className="field mt-1" value={form.sourceObservedOn ?? ''} onChange={(event) => setForm({ ...form, sourceObservedOn: event.target.value || null })} /></label>
      <label className="block">{en ? 'Activity' : 'Activité'}<textarea required maxLength={2000} className="field mt-1" value={form.activity} onChange={(event) => setForm({ ...form, activity: event.target.value })} /></label>
      <label className="block">{en ? 'Location, if known' : 'Localisation, si connue'}<input maxLength={200} className="field mt-1" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label>
      <OpportunityTradePicker trades={trades} value={form.trades} onChange={(value) => setForm({ ...form, trades: value })} disabled={busy} />
      <CompanyDuplicateCheck name={form.name} sourceUrl={form.sourceUrl} excludeId={prospect.id} en={en} onSelect={onSelect} />
      <div className="flex flex-wrap gap-3">
        <button disabled={busy || !form.trades.length} className="rounded bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Save correction' : 'Enregistrer la correction'}</button>
        <button type="button" disabled={busy} className="underline" onClick={async () => {
          setForm(null); setError('');
          try { await onUpdated(); } catch (err) { setError(err instanceof Error ? err.message : (en ? 'Could not refresh.' : 'Actualisation impossible.')); }
        }}>{en ? 'Cancel and refresh' : 'Annuler et actualiser'}</button>
      </div>
    </form>}
    {open && <>
      {historyError && <p role="alert" className="text-red-700">{historyError.message}</p>}
      {!history && !historyError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
      {!historyError && history?.length === 0 && <p className="text-stone-600">{en ? 'No corrections recorded.' : 'Aucune correction enregistrée.'}</p>}
      {!historyError && history?.map((change) => <div key={change.id} className="space-y-1 rounded bg-stone-50 p-3">
        <p><strong>{en ? 'Revision' : 'Révision'} {change.revision}</strong> · {change.createdById} · {new Date(change.createdAt).toLocaleString(en ? 'en-GB' : 'fr-FR')}</p>
        {fields.filter(({ key }) => JSON.stringify(change.previousValues[key] ?? null) !== JSON.stringify(change.updatedValues[key] ?? null)).map(({ key, label }) => <div key={key} className="break-words">
          <strong>{label}</strong> — {en ? 'Before' : 'Avant'} : {display(change.previousValues[key])} → {en ? 'After' : 'Après'} : {display(change.updatedValues[key])}
        </div>)}
      </div>)}
    </>}
  </div>;
}
