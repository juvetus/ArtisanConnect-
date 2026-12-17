'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';

export function CompanyInterests() {
  const { language } = useLanguage();
  const en = language === 'en';
  const { data, error, mutate } = useSWR('company-interests', api.companyInterests);
  const { data: retention, error: retentionError, mutate: refreshRetention } = useSWR('company-interest-retention', api.companyInterestRetention);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');

  async function send(id: string, noticeId: string, channel: 'email' | 'whatsapp') {
    if (!window.confirm(en
      ? 'Have you checked the company, consent, match and message? Approve this send?'
      : 'Avez-vous vérifié l’entreprise, son accord, le rapprochement et le message ? Confirmer cet envoi ?')) return;
    setBusy(true); setMessage(''); setFailure('');
    try {
      const result = await api.sendCompanyInterest(id, noticeId, channel);
      if (result.status === 'failed') setFailure(result.error || (en ? 'Delivery failed.' : 'Envoi échoué.'));
      else setMessage(en ? 'Accepted for delivery; this does not confirm receipt.' : 'Envoi accepté ; cela ne confirme pas la réception.');
      await mutate();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : (en ? 'Delivery failed.' : 'Envoi impossible.'));
      await mutate();
    } finally { setBusy(false); }
  }

  async function withdraw(id: string) {
    if (!window.confirm(en ? 'Withdraw both contact permissions at the company’s request?' : 'Retirer les deux accords à la demande de l’entreprise ?')) return;
    setBusy(true); setMessage(''); setFailure('');
    try {
      await api.withdrawCompanyInterestByAdmin(id);
      setMessage(en ? 'Contact permissions withdrawn.' : 'Accords de contact retirés.');
      await mutate();
      await refreshRetention();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : (en ? 'Withdrawal failed.' : 'Retrait impossible.'));
    } finally { setBusy(false); }
  }

  return <section id="demandes-entreprises" className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
    <details>
      <summary className="cursor-pointer text-xl font-semibold"><h2 className="inline">{en ? 'Voluntary company requests' : 'Demandes volontaires d’entreprises'}</h2></summary>
      <div className="mt-4 space-y-4">
    <p className="text-sm text-stone-600">{en ? 'Details and contact permissions are self-declared, not verified. Check each company and consent before approving a message. Matches do not prove eligibility.' : 'Les informations et accords sont déclarés par le demandeur, non vérifiés. Contrôlez l’entreprise et son accord avant chaque envoi. Un rapprochement ne prouve pas l’éligibilité.'}</p>
    <div className="space-y-2 rounded-md bg-stone-50 p-4 text-sm text-stone-700">
      <p>{en ? 'To receive requests, approve an authorized group, prepare the company invitation and send it or mark it sent after sending. Companies then submit their details and choose their contact channels.' : 'Pour recevoir des demandes, approuvez un groupe autorisé, préparez l’appel aux entreprises et envoyez-le ou marquez-le envoyé après son envoi. Les entreprises renseignent ensuite leurs informations et choisissent leurs canaux de contact.'} <a href="/admin/group-connectors" className="text-amber-800 underline">{en ? 'Open group connectors' : 'Ouvrir les connecteurs de groupes'}</a></p>
      <p>{en ? 'Published, unexpired notices with a shared trade appear below each request. Review the company, channel permission and message, then approve each send separately. Channels must also be enabled and configured.' : 'Les avis publiés et non expirés partageant un métier apparaissent sous chaque demande. Vérifiez l’entreprise, l’accord du canal et le message, puis validez chaque envoi séparément. Les canaux doivent aussi être activés et configurés.'}</p>
      <p>{en ? 'This list does not create prospect records or commercial agreements. Failed or interrupted sends are not retried automatically; check the provider before any manual action.' : 'Cette liste ne crée ni fiche prospect ni accord commercial. Les envois échoués ou interrompus ne sont pas relancés automatiquement ; vérifiez le fournisseur avant toute intervention manuelle.'}</p>
    </div>
    <p className="text-sm text-amber-900">{en ? 'Withdrawals awaiting review after 21 days' : 'Retraits à réexaminer après 21 jours'} : {retentionError ? (en ? 'unavailable' : 'indisponible') : retention?.due ?? '…'}. {en ? 'No automatic deletion; legal approval is pending.' : 'Aucune suppression automatique ; validation juridique en attente.'}</p>
    <div className="rounded bg-amber-50 p-3 text-sm">
      <p>{en ? 'Message parameters (sent in French):' : 'Paramètres du message (envoyés en français) :'}</p>
      <p>Opportunité pour votre activité</p>
      <p>Une opportunité peut correspondre à votre activité. Consultez ArtisanConnect pour les modalités. Pour ne plus recevoir de messages, contactez notre équipe.</p>
      <p>/contact?topic=partnership</p>
      <p>{en ? 'WhatsApp also uses the approved template; verify its text before enabling this channel. No tender details are disclosed.' : 'WhatsApp utilise aussi le modèle approuvé : vérifiez son texte avant activation. Aucun détail de l’avis n’est dévoilé.'}</p>
    </div>
    {data?.length === 0 && <p>{en ? 'No company requests.' : 'Aucune demande entreprise.'}</p>}
    {data?.map((item) => <article key={item.id} className="space-y-2 border-t pt-4 text-sm">
      <h3 className="font-semibold">{item.name}{item.withdrawnAt ? (en ? ' — permission withdrawn' : ' — accord retiré') : ''}</h3>
      {item.withdrawnAt && <p className="text-amber-900">{en ? 'Proposed review date (21 days after withdrawal)' : 'Date proposée de réexamen (21 jours après retrait)'} : {new Date(new Date(item.withdrawnAt).getTime() + 21 * 86400000).toLocaleDateString()}. {en ? 'No automatic deletion: legal review and evidence retention rules are pending.' : 'Aucune suppression automatique : validation juridique et durée des preuves à définir.'}</p>}
      <p>{item.activity} · {item.location}</p>
      {item.source?.url && <a className="text-amber-800 underline" href={item.source.url} target="_blank" rel="noopener noreferrer">{en ? 'Recruitment source' : 'Source de recrutement'} : {item.source.name}</a>}
      {item.phone && <p>WhatsApp : {item.phone} · {en ? 'declared permission' : 'accord déclaré'} {item.whatsappConsentAt && new Date(item.whatsappConsentAt).toLocaleString()}</p>}
      {item.email && <p>Email : {item.email} · {en ? 'declared permission' : 'accord déclaré'} {item.emailConsentAt && new Date(item.emailConsentAt).toLocaleString()}</p>}
      {!item.withdrawnAt && <button type="button" disabled={busy} onClick={() => void withdraw(item.id)} className="text-red-700 underline disabled:opacity-50">{en ? 'Withdraw permissions on request' : 'Retirer les accords sur demande'}</button>}
      {!item.matches.length && <p>{en ? 'No active matching notice.' : 'Aucun avis actif correspondant.'}</p>}
      {item.matches.map((match) => <div key={match.id} className="space-y-2 rounded bg-stone-50 p-3">
        <p><strong>{match.title}</strong> · {match.trades.join(', ')}{match.sameLocation ? (en ? ' · same location' : ' · même localisation') : ''}</p>
        <p>{en ? 'Deadline' : 'Échéance'} : {new Date(match.deadline).toLocaleString()}</p>
        {match.deliveries.map((delivery) => <p key={delivery.channel}>{delivery.channel} : {delivery.status}{delivery.error ? ` — ${delivery.error}` : ''}</p>)}
        {!item.withdrawnAt && <div className="flex flex-wrap gap-2">
          {item.phone && !match.deliveries.some((delivery) => delivery.channel === 'whatsapp') && <button type="button" disabled={busy} onClick={() => void send(item.id, match.id, 'whatsapp')} className="rounded bg-green-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Approve WhatsApp' : 'Valider WhatsApp'}</button>}
          {item.email && !match.deliveries.some((delivery) => delivery.channel === 'email') && <button type="button" disabled={busy} onClick={() => void send(item.id, match.id, 'email')} className="rounded bg-amber-700 px-3 py-2 text-white disabled:opacity-50">{en ? 'Approve email' : 'Valider email'}</button>}
        </div>}
      </div>)}
    </article>)}
      </div>
    </details>
    {(error || failure) && <p role="alert" className="text-red-700">{failure || error?.message}</p>}
    {retentionError && <p role="alert" className="text-red-700">{en ? 'Unable to load the withdrawal review count.' : 'Impossible de charger le nombre de retraits à réexaminer.'}</p>}
    {message && <p role="status" className="text-green-700">{message}</p>}
  </section>;
}
