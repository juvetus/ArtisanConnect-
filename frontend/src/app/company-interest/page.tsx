'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { OpportunityTradePicker } from '@/components/OpportunityTradePicker';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';

export default function CompanyInterestPage() {
  return <Suspense fallback={<p className="p-6">Chargement…</p>}><CompanyInterestForm /></Suspense>;
}

function CompanyInterestForm() {
  const { language } = useLanguage();
  const en = language === 'en';
  const sourceProposalId = useSearchParams().get('sourceProposalId') ?? '';
  const { data: trades, error: tradesError } = useSWR('company-interest-trades', api.companyInterestTrades);
  const [values, setValues] = useState({ name: '', activity: '', location: '', trades: [] as string[], phone: '', email: '', whatsappConsent: false, emailConsent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [withdrawalLink, setWithdrawalLink] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const result = await api.submitCompanyInterest({ ...values, sourceProposalId });
      setWithdrawalLink(`${window.location.origin}/company-interest/withdraw#${result.withdrawalToken}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Submission failed.' : 'Envoi impossible.'));
    } finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
    <h1 className="text-3xl font-semibold">{en ? 'Company opportunities' : 'Opportunités pour votre entreprise'}</h1>
    <p>{en ? 'Tell us about your business. An administrator reviews each opportunity before any message is sent. No account is created.' : 'Présentez votre activité. Un administrateur examine chaque opportunité avant tout message. Aucun compte n’est créé.'}</p>
    {withdrawalLink ? <div role="status" className="space-y-3 rounded-lg bg-green-50 p-5">
      <p>{en ? 'Your request was received. Save this private link to withdraw all contact permissions:' : 'Votre demande a été reçue. Conservez ce lien privé pour retirer tous vos accords de contact :'}</p>
      <a className="break-all underline" href={withdrawalLink}>{withdrawalLink}</a>
      <p>{en ? 'If you lose it, contact ArtisanConnect to request withdrawal.' : 'Si vous le perdez, contactez ArtisanConnect pour demander le retrait.'}</p>
    </div> : !sourceProposalId ? <p role="alert">{en ? 'Open the link shared in the recruitment announcement.' : 'Ouvrez le lien partagé dans l’annonce de recrutement.'}</p> :
      <form className="space-y-4 rounded-lg border p-5" onSubmit={submit}>
        {(error || tradesError) && <p role="alert" className="text-red-700">{error || tradesError?.message}</p>}
        <label className="block text-sm">{en ? 'Company name' : 'Nom de l’entreprise'}<input required maxLength={200} className="field mt-1" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>
        <label className="block text-sm">{en ? 'Activity' : 'Activité'}<textarea required maxLength={2000} className="field mt-1" value={values.activity} onChange={(e) => setValues({ ...values, activity: e.target.value })} /></label>
        <label className="block text-sm">{en ? 'City or region' : 'Ville ou région'}<input required maxLength={200} className="field mt-1" value={values.location} onChange={(e) => setValues({ ...values, location: e.target.value })} /></label>
        {trades && <OpportunityTradePicker trades={trades} value={values.trades} onChange={(value) => setValues({ ...values, trades: value })} />}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={values.whatsappConsent} onChange={(e) => setValues({ ...values, whatsappConsent: e.target.checked })} />{en ? 'I agree to receive opportunity messages from ArtisanConnect on WhatsApp.' : 'J’accepte de recevoir sur WhatsApp des messages d’ArtisanConnect au sujet des opportunités.'}</label>
        {values.whatsappConsent && <label className="block text-sm">{en ? 'WhatsApp number with country code' : 'Numéro WhatsApp avec indicatif'}<input required type="tel" placeholder="+237..." maxLength={32} className="field mt-1" value={values.phone} onChange={(e) => setValues({ ...values, phone: e.target.value })} /></label>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={values.emailConsent} onChange={(e) => setValues({ ...values, emailConsent: e.target.checked })} />{en ? 'I agree to receive opportunity messages from ArtisanConnect by email.' : 'J’accepte de recevoir par email des messages d’ArtisanConnect au sujet des opportunités.'}</label>
        {values.emailConsent && <label className="block text-sm">{en ? 'Professional email' : 'Email professionnel'}<input required type="email" maxLength={254} className="field mt-1" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} /></label>}
        <p className="text-xs text-stone-600">{en ? 'Choose at least one channel. You may withdraw all permissions at any time using the private link provided after submission or by contacting us.' : 'Choisissez au moins un canal. Vous pouvez retirer tous vos accords à tout moment avec le lien privé fourni après l’envoi ou en nous contactant.'} <Link className="underline" href="/confidentialite">{en ? 'Privacy' : 'Confidentialité'}</Link></p>
        <button disabled={busy || !trades || !values.trades.length || (!values.whatsappConsent && !values.emailConsent)} className="rounded-md bg-stone-900 px-4 py-2 text-white disabled:opacity-50">{busy ? '…' : (en ? 'Submit' : 'Envoyer ma demande')}</button>
      </form>}
  </main>;
}
