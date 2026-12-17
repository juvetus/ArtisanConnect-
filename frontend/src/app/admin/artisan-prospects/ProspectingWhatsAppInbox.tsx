'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';

type Inbox = Awaited<ReturnType<typeof api.prospectingWhatsAppMessages>>;
type Message = Inbox['items'][number];

function InboxMessage({ message, en, registrationUrl, refresh }: {
  message: Message; en: boolean; registrationUrl: string | null; refresh: () => Promise<unknown>;
}) {
  const [text, setText] = useState('');
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lead = message.candidates.find((candidate) => candidate.id === message.sourceLeadId);
  const classifications = en
    ? { interested: 'Possible interest', declined: 'Possible refusal', other: 'Requires review' }
    : { interested: 'Intérêt possible', declined: 'Refus possible', other: 'À examiner' };
  const replyLabels = en
    ? { none: 'No reply sent', sending: 'Send in progress', submitted: 'Accepted by WhatsApp; delivery not verified', uncertain: 'Send outcome uncertain: check WhatsApp before retrying' }
    : { none: 'Aucune réponse envoyée', sending: 'Envoi en cours', submitted: 'Accepté par WhatsApp ; livraison non vérifiée', uncertain: 'Résultat incertain : vérifiez WhatsApp avant toute nouvelle tentative' };
  const expired = !message.replyWindowOpen;

  async function action(run: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await run(); await refresh(); }
    catch (err) {
      const actionError = err instanceof Error ? err.message : (en ? 'Action failed.' : 'Action impossible.');
      setError(actionError);
      try { await refresh(); } catch (refreshError) {
        const detail = refreshError instanceof Error ? refreshError.message : (en ? 'Could not refresh the inbox.' : 'Actualisation de la file impossible.');
        setError(`${actionError} ${detail}`);
      }
    } finally { setBusy(false); }
  }

  function insertSuggestion() {
    if (text.trim() && !window.confirm(en ? 'Replace the current draft?' : 'Remplacer le brouillon actuel ?')) return;
    if (lead?.kind === 'artisan' && registrationUrl) {
      setText(en ? `Hello, thank you for your interest. You can register as an artisan at ${registrationUrl}.` : `Bonjour, merci pour votre intérêt. Vous pouvez vous inscrire comme artisan sur ${registrationUrl}.`);
    } else {
      setText(en ? 'Hello, thank you for your interest. Our team would be pleased to discuss ArtisanConnect with you.' : 'Bonjour, merci pour votre intérêt. Notre équipe sera ravie d’échanger avec vous pour vous présenter ArtisanConnect.');
    }
    setApproved(false);
  }

  return <article className="space-y-3 rounded border border-stone-200 p-3 text-sm">
    <p><strong>{en ? 'WhatsApp sender' : 'Expéditeur WhatsApp'} :</strong> {message.senderId} · {new Date(message.receivedAt).toLocaleString(en ? 'en-GB' : 'fr-FR')}</p>
    <p><strong>{en ? 'Agent indication' : 'Indication de l’agent'} :</strong> {classifications[message.classification]} · {en ? 'verify manually' : 'à vérifier manuellement'}</p>
    {message.text !== null
      ? <p className="whitespace-pre-wrap break-words rounded bg-stone-50 p-2">{message.text}</p>
      : <p>{en ? `Non-text message (${message.messageType}); media was not downloaded.` : `Message non textuel (${message.messageType}) ; aucun média téléchargé.`}</p>}
    <p>{replyLabels[message.replyStatus]}</p>
    {message.replyText && <p className="whitespace-pre-wrap break-words rounded bg-stone-50 p-2"><strong>{en ? 'Approved reply' : 'Réponse validée'} :</strong> {message.replyText}</p>}
    {message.replyProviderId && <p>{en ? 'Provider reference' : 'Référence fournisseur'} : {message.replyProviderId}</p>}
    {message.status === 'pending' && <>
      <div className="space-y-1">
        <p><strong>{en ? 'Possible source records' : 'Fiches sources possibles'}</strong> — {en ? 'a matching number does not prove identity.' : 'un numéro identique ne prouve pas l’identité.'}</p>
        {!message.candidates.length && <p>{en ? 'Unknown or unrecognized number. Review manually; no response can be sent from this queue.' : 'Numéro inconnu ou non reconnu. Examinez-le manuellement ; aucun envoi n’est possible depuis cette file.'}</p>}
        {message.candidates.map((candidate) => <div key={candidate.id} className="flex flex-wrap items-center gap-2">
          <span>{candidate.name} · {candidate.location} · {candidate.source.toUpperCase()} · {candidate.kind === 'village' ? (en ? 'village' : 'village') : (en ? 'artisan' : 'artisan')}</span>
          {message.sourceLeadId === candidate.id ? <strong>{en ? 'Selected after review' : 'Associée après vérification'}</strong>
            : <button type="button" disabled={busy || message.replyStatus !== 'none'} className="text-amber-800 underline disabled:opacity-50" onClick={() => {
              if (!window.confirm(en ? 'Confirm that you verified this is the correct source record?' : 'Confirmez-vous avoir vérifié que cette fiche correspond à l’expéditeur ?')) return;
              setApproved(false); setText('');
              void action(() => api.associateProspectingWhatsApp(message.id, candidate.id));
            }}>{en ? 'Verify and associate' : 'Vérifier et associer'}</button>}
        </div>)}
      </div>
      {message.sourceLeadId && !lead && <p role="alert" className="text-red-700">{en ? 'The associated contact no longer matches the source; sending is blocked.' : 'Le contact associé ne correspond plus à la source ; l’envoi est bloqué.'}</p>}
      {message.replyStatus === 'none' && lead && <>
        {message.classification === 'declined' && <p className="text-red-700">{en ? 'Possible refusal: replies from this inbox are blocked.' : 'Refus possible : les réponses depuis cette file sont bloquées.'}</p>}
        {expired && <p className="text-red-700">{en ? 'The 24-hour reply window has expired. No free-text reply can be sent here.' : 'La fenêtre de réponse de 24 heures est expirée. Aucun message libre ne peut être envoyé ici.'}</p>}
        {message.classification === 'interested' && <div>
          <button type="button" disabled={busy} className="text-amber-800 underline disabled:opacity-50" onClick={insertSuggestion}>{en ? 'Use suggested reply' : 'Utiliser la réponse proposée'}</button>
          {lead.kind === 'artisan' && !registrationUrl && <p className="text-amber-900">{en ? 'Registration link unavailable: configure an HTTPS FRONTEND_URL.' : 'Lien d’inscription indisponible : configurez FRONTEND_URL en HTTPS.'}</p>}
        </div>}
        <label className="block">{en ? 'Reply to review' : 'Réponse à vérifier'}
          <textarea maxLength={4096} rows={4} className="field mt-1" value={text} onChange={(event) => { setText(event.target.value); setApproved(false); }} />
        </label>
        <label className="flex items-start gap-2"><input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />{en ? 'I verified the recipient, message and authorization to reply.' : 'J’ai vérifié le destinataire, le message et l’autorisation de répondre.'}</label>
        <button type="button" disabled={busy || !approved || !text.trim() || expired || message.classification === 'declined'} className="rounded bg-green-700 px-3 py-2 text-white disabled:opacity-50" onClick={() => {
          if (!window.confirm(en ? 'Send this reviewed reply through WhatsApp?' : 'Envoyer cette réponse vérifiée via WhatsApp ?')) return;
          void action(() => api.replyProspectingWhatsApp(message.id, text));
        }}>{en ? 'Approve and send' : 'Valider et envoyer'}</button>
      </>}
      <button type="button" disabled={busy || message.replyStatus === 'sending'} className="block text-stone-700 underline disabled:opacity-50" onClick={() => {
        if (!window.confirm(en ? 'Close this inbox item?' : 'Clore cet élément de la file ?')) return;
        void action(() => api.closeProspectingWhatsApp(message.id));
      }}>{en ? 'Mark reviewed and close' : 'Marquer examiné et clore'}</button>
    </>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </article>;
}

export function ProspectingWhatsAppInbox({ en }: { en: boolean }) {
  const [status, setStatus] = useState<'pending' | 'closed'>('pending');
  const [skip, setSkip] = useState(0);
  const { data, error, mutate } = useSWR(['prospecting-whatsapp', status, skip], () => api.prospectingWhatsAppMessages(status, skip));

  return <section className="space-y-3 text-sm">
    <p>{en ? 'All incoming messages on the connected business number, including unrelated or unknown contacts, appear here. Records are purged daily after 365 days; media is not downloaded.' : 'Tous les messages reçus sur le numéro professionnel connecté, y compris les contacts inconnus ou hors prospection, apparaissent ici. Les données sont purgées quotidiennement après 365 jours ; les médias ne sont pas téléchargés.'}</p>
    <p>{en ? 'Nothing is sent automatically. Verify the source, recipient and permission; every reply requires administrator approval. Messages sent manually outside this inbox are not tracked here.' : 'Aucun envoi automatique. Vérifiez la source, le destinataire et l’autorisation ; chaque réponse exige la validation d’un administrateur. Les messages envoyés manuellement hors de cette file n’y sont pas suivis.'}</p>
    {data && !data.enabled && <p role="alert" className="rounded bg-amber-50 p-2 text-amber-900">{en ? 'Reception is disabled. Configure and enable the prospecting webhook before use.' : 'La réception est désactivée. Configurez et activez le webhook de prospection avant utilisation.'}</p>}
    {error && <p role="alert" className="text-red-700">{error.message}</p>}
    <label>{en ? 'Status' : 'Statut'} <select className="rounded border p-1" value={status} onChange={(event) => { setStatus(event.target.value === 'closed' ? 'closed' : 'pending'); setSkip(0); }}>
      <option value="pending">{en ? 'To review' : 'À examiner'}</option>
      <option value="closed">{en ? 'Closed' : 'Clos'}</option>
    </select></label>
    {data && !data.items.length && <p>{en ? 'No messages in this page.' : 'Aucun message sur cette page.'}</p>}
    {data?.items.map((message) => <InboxMessage key={message.id} message={message} en={en} registrationUrl={data.registrationUrl} refresh={mutate} />)}
    {data && (skip > 0 || data.count > 50) && <div className="flex items-center justify-between">
      <button type="button" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - 50))} className="rounded border px-3 py-1 disabled:opacity-40">{en ? 'Previous' : 'Précédent'}</button>
      <span>{data.items.length ? `${skip + 1}–${Math.min(skip + 50, data.count)}` : '0'} / {data.count}</span>
      <button type="button" disabled={skip + 50 >= data.count} onClick={() => setSkip(skip + 50)} className="rounded border px-3 py-1 disabled:opacity-40">{en ? 'Next' : 'Suivant'}</button>
    </div>}
  </section>;
}
