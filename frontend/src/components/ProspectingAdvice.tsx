'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { prospectingPhoneChoices, prospectingWhatsappHref } from '@/lib/whatsapp';

type Advice = Awaited<ReturnType<typeof api.analyzeProspect>>;

function draftFor(subject: Advice['subject'], en: boolean) {
  if (en) {
    if (subject === 'village') return 'Hello,\n\nI would like to introduce ArtisanConnect and discuss a possible partnership with your craft village. Would you be interested in learning more?\n\n[Your name]';
    if (subject === 'company') return 'Hello,\n\nI would like to introduce ArtisanConnect and discuss potential opportunities to connect your company with artisans. Would you be interested in learning more?\n\n[Your name]';
    return 'Hello,\n\nI would like to introduce ArtisanConnect, a platform for artisans. Would you be interested in learning more?\n\n[Your name]';
  }
  if (subject === 'village') return 'Bonjour,\n\nJe souhaite vous présenter ArtisanConnect et échanger sur un éventuel partenariat avec votre village artisanal. Souhaitez-vous en savoir plus ?\n\n[Votre nom]';
  if (subject === 'company') return 'Bonjour,\n\nJe souhaite vous présenter ArtisanConnect et échanger sur les possibilités de mise en relation de votre entreprise avec des artisans. Souhaitez-vous en savoir plus ?\n\n[Votre nom]';
  return 'Bonjour,\n\nJe souhaite vous présenter ArtisanConnect, une plateforme destinée aux artisans. Souhaitez-vous en savoir plus ?\n\n[Votre nom]';
}

export function ProspectingAdvice({ kind, id, en, onSelectDuplicate, sourcePhone }: {
  kind: 'artisan' | 'company'; id: string; en: boolean; onSelectDuplicate?: (id: string) => void; sourcePhone?: string | null;
}) {
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState('');
  const [contactApproved, setContactApproved] = useState(false);
  const whatsappLink = prospectingWhatsappHref(phone, draft);
  const phoneChoices = sourcePhone ? prospectingPhoneChoices(sourcePhone) : [];
  const labels: Record<string, string> = en
    ? { name: 'same name', location: 'same location', current_source: 'same source', previous_source: 'previous source' }
    : { name: 'même nom', location: 'même localisation', current_source: 'même source', previous_source: 'ancienne source' };

  async function analyze() {
    setBusy(true); setError(''); setAdvice(null); setDraft(''); setContactApproved(false);
    try {
      const result = await api.analyzeProspect(kind, id);
      setAdvice(result);
      setDraft(draftFor(result.subject, en));
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Analysis failed.' : 'Analyse impossible.'));
    } finally { setBusy(false); }
  }

  return <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-3 text-sm">
    <button type="button" disabled={busy} onClick={() => void analyze()} className="font-medium text-amber-800 underline disabled:opacity-50">
      {busy ? (en ? 'Analyzing…' : 'Analyse en cours…') : (en ? 'Analyze with the prospecting agent' : 'Analyser avec l’agent de prospection')}
    </button>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {advice && <>
      <p className="text-stone-700">{en ? 'Local keyword suggestions, not verified facts. Review the source and duplicates before deciding; no record is changed.' : 'Suggestions par mots-clés locaux, non vérifiées. Contrôlez la source et les doublons avant toute décision ; aucune fiche n’est modifiée.'}</p>
      {advice.subject === 'village'
        ? <p>{en ? 'Village partner, not an individual artisan: no trade is assigned.' : 'Village partenaire, pas un artisan individuel : aucun métier attribué.'}</p>
        : <div><strong>{en ? 'Suggested trades' : 'Métiers suggérés'}</strong>
          {advice.trades.length ? <ul className="list-disc pl-5">{advice.trades.map(({ trade, evidence }) => <li key={trade}>{trade} · {en ? 'keywords' : 'mots-clés'} : {evidence.join(', ')}</li>)}</ul>
            : <p>{en ? 'No suggestion from the recorded activity. Check the source manually.' : 'Aucune suggestion à partir de l’activité enregistrée. Vérifiez la source manuellement.'}</p>}
        </div>}
      <div><strong>{en ? 'Possible duplicates' : 'Doublons possibles'}</strong>
        {advice.duplicates.length ? <ul className="list-disc pl-5">{advice.duplicates.map((duplicate) => <li key={duplicate.id}>
          {onSelectDuplicate ? <button type="button" className="underline" onClick={() => onSelectDuplicate(duplicate.id)}>{duplicate.name}</button> : duplicate.name}
          {duplicate.location ? ` · ${duplicate.location}` : ''} — {duplicate.reasons.map((reason) => labels[reason] ?? reason).join(', ')}
        </li>)}</ul> : <p>{en ? 'None found by these checks; other duplicates may exist.' : 'Aucun détecté par ces contrôles ; d’autres doublons peuvent exister.'}</p>}
        {advice.truncated && <p>{en ? 'Only the first 20 results are shown.' : 'Seuls les 20 premiers résultats sont affichés.'}</p>}
      </div>
      <label className="block font-medium">{en ? 'Editable message draft (not sent or saved)' : 'Brouillon modifiable (ni envoyé ni enregistré)'}
        <textarea rows={5} className="field mt-1 font-normal" value={draft} onChange={(event) => { setDraft(event.target.value); setContactApproved(false); }} />
      </label>
      <p className="text-stone-700">{en ? 'Before any contact, check that the channel and purpose are authorized and obtain consent where required. Published contact details do not establish consent. This draft is not an invitation.' : 'Avant tout contact, vérifiez que le canal et la finalité sont autorisés et obtenez le consentement si nécessaire. Des coordonnées publiées ne prouvent pas un consentement. Ce brouillon n’est pas une invitation.'}</p>
      {sourcePhone && <div className="space-y-2 border-t border-amber-200 pt-2">
        <p>{en ? 'Select one number from the source above and enter it below. WhatsApp availability is not verified.' : 'Choisissez un seul numéro parmi ceux de la source ci-dessus et saisissez-le ci-dessous. Sa disponibilité sur WhatsApp n’est pas vérifiée.'}</p>
        {phoneChoices.length > 0 && <div className="flex flex-wrap gap-2">{phoneChoices.map((choice) => <button key={choice} type="button" className="rounded border border-green-700 px-2 py-1 text-green-800" onClick={() => { setPhone(choice); setContactApproved(false); }}>{choice}</button>)}</div>}
        <label className="block">{en ? 'Recipient number' : 'Numéro du destinataire'}
          <input type="tel" inputMode="tel" autoComplete="off" className="field mt-1" value={phone} placeholder="+237 6XX XXX XXX" onChange={(event) => { setPhone(event.target.value); setContactApproved(false); }} />
        </label>
        {phone.trim() && !whatsappLink && draft.trim() && <p role="alert" className="text-red-700">{en ? 'Enter one valid number; include the country code for numbers outside Cameroon.' : 'Saisissez un seul numéro valide ; indiquez le code pays pour un numéro hors Cameroun.'}</p>}
        {!draft.trim() && <p role="alert" className="text-red-700">{en ? 'Enter a message before opening WhatsApp.' : 'Renseignez un message avant d’ouvrir WhatsApp.'}</p>}
        <label className="flex items-start gap-2"><input type="checkbox" checked={contactApproved} onChange={(event) => setContactApproved(event.target.checked)} />{en ? 'I have checked that this WhatsApp contact is authorized for this recipient and purpose.' : 'J’ai vérifié que ce contact WhatsApp est autorisé pour ce destinataire et cette finalité.'}</label>
        {whatsappLink && contactApproved
          ? <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="inline-block rounded bg-green-700 px-3 py-2 text-white">{en ? 'Open WhatsApp' : 'Ouvrir WhatsApp'}</a>
          : <button type="button" disabled className="rounded bg-green-700 px-3 py-2 text-white opacity-50">{en ? 'Open WhatsApp' : 'Ouvrir WhatsApp'}</button>}
        <p className="text-stone-700">{en ? 'WhatsApp opens with this number and message. You must send it there; ArtisanConnect does not record delivery or this confirmation.' : 'WhatsApp s’ouvre avec ce numéro et ce message. Vous devez l’envoyer dans WhatsApp ; ArtisanConnect n’enregistre ni l’envoi ni cette confirmation.'}</p>
      </div>}
    </>}
  </div>;
}
