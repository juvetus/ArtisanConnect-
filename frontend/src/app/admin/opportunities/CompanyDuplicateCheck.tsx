'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { CompanyProspectDuplicate } from '@/lib/opportunities';

export function CompanyDuplicateCheck({ name, sourceUrl, excludeId, en, onSelect }: {
  name: string; sourceUrl: string; excludeId?: string; en: boolean; onSelect?: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<{
    name: string; sourceUrl: string; items?: CompanyProspectDuplicate[]; truncated?: boolean; error?: string;
  } | null>(null);
  const result = checked?.name === name && checked.sourceUrl === sourceUrl ? checked : null;
  const labels = {
    name: en ? 'same normalized name' : 'même nom normalisé',
    current_source: en ? 'same current source' : 'même source actuelle',
    previous_source: en ? 'same previous source' : 'même source antérieure',
  };
  return <div className="space-y-2 rounded border border-stone-200 p-3 text-sm">
    <button type="button" disabled={busy || (!name.trim() && !sourceUrl.trim())} className="text-amber-800 underline disabled:opacity-50" onClick={async () => {
      setBusy(true); setChecked(null);
      try {
        const data = await api.checkCompanyProspectDuplicates({ name, sourceUrl, ...(excludeId ? { excludeId } : {}) });
        setChecked({ name, sourceUrl, ...data });
      } catch (error) {
        setChecked({ name, sourceUrl, error: error instanceof Error ? error.message : (en ? 'Duplicate check failed.' : 'Vérification impossible.') });
      } finally { setBusy(false); }
    }}>{busy ? (en ? 'Checking…' : 'Vérification…') : (en ? 'Check for possible duplicates' : 'Rechercher les doublons possibles')}</button>
    <p className="text-stone-600">{en ? 'Checks the exact normalized name and source, including recorded previous sources. Results require human review and may not include all duplicates.' : 'Recherche un nom normalisé ou une source exacte, y compris les sources antérieures enregistrées. Les résultats nécessitent une vérification humaine et peuvent ne pas couvrir tous les doublons.'}</p>
    {result?.error && <p role="alert" className="text-red-700">{result.error}</p>}
    {result?.items && <>
      {result.items.length === 0 && <p role="status">{en ? 'No match found at the time of this check.' : 'Aucune correspondance trouvée au moment de la vérification.'}</p>}
      {result.items.map((item) => <div key={item.id} className="rounded bg-amber-50 p-2">
        <p><a className="font-medium text-amber-800 underline" href={`#prospect-${item.id}`} onClick={onSelect ? (event) => { event.preventDefault(); onSelect(item.id); } : undefined}>{item.name}</a> · {item.location || (en ? 'Location unknown' : 'Localisation inconnue')} · {item.status === 'verified' ? (en ? 'Reviewed' : 'Vérifié') : item.status === 'rejected' ? (en ? 'Rejected' : 'Rejeté') : (en ? 'Pending review' : 'À vérifier')}</p>
        <p>{item.reasons.map((reason) => labels[reason]).join(' · ')}</p>
        <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="break-all text-amber-800 underline">{item.sourceUrl}</a>
      </div>)}
      {result.truncated && <p className="text-amber-900">{en ? 'Only the first 20 matches are shown.' : 'Seules les 20 premières correspondances sont affichées.'}</p>}
    </>}
  </div>;
}
