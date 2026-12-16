'use client';

import { type FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';

export default function ArtisanInterestPage() {
  return (
    <Suspense fallback={<p className="p-6 text-stone-600">Chargement…</p>}>
      <ArtisanInterestForm />
    </Suspense>
  );
}

function ArtisanInterestForm() {
  const searchParams = useSearchParams();
  const sourceProposalId = searchParams.get('sourceProposalId') ?? '';
  const { language } = useLanguage();
  const en = language === 'en';
  const [values, setValues] = useState({
    name: '',
    email: '',
    phone: '',
    trade: '',
    region: '',
    emailConsent: false,
    whatsappOptIn: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.submitArtisanProspect({
        ...values,
        phone: values.whatsappOptIn ? values.phone : undefined,
        sourceProposalId,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Could not submit your interest.' : 'Impossible d’envoyer votre candidature.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">ArtisanConnect</p>
        <h1 className="text-3xl font-semibold">{en ? 'Interested in joining as an artisan?' : 'Vous souhaitez rejoindre ArtisanConnect comme artisan ?'}</h1>
        <p className="text-stone-600">
          {en
            ? 'Share your professional details. An administrator will review your request before sending any invitation.'
            : 'Présentez votre activité. Un administrateur examinera votre demande avant tout envoi d’invitation.'}
        </p>
      </header>

      {submitted ? (
        <p role="status" className="rounded-lg bg-green-50 p-5 text-green-900">
          {en
            ? 'Thank you. Your details have been sent to the ArtisanConnect team for review. No invitation has been sent yet.'
            : 'Merci. Votre demande a été transmise à l’équipe ArtisanConnect pour examen. Aucune invitation n’a encore été envoyée.'}
        </p>
      ) : !sourceProposalId ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-5 text-amber-900">
          {en ? 'This recruitment link is incomplete. Please open the link shared in the recruitment announcement.' : 'Ce lien de recrutement est incomplet. Ouvrez le lien partagé dans l’annonce.'}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
          {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <label className="block text-sm font-medium">
            {en ? 'Full name' : 'Nom complet'}
            <input className="field mt-1" autoComplete="name" maxLength={120} required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            {en ? 'Email address' : 'Adresse email'}
            <input className="field mt-1" type="email" autoComplete="email" maxLength={254} required value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            {en ? 'Trade / expertise' : 'Métier / savoir-faire'}
            <input className="field mt-1" maxLength={120} required value={values.trade} onChange={(event) => setValues({ ...values, trade: event.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            {en ? 'City or region' : 'Ville ou région'}
            <input className="field mt-1" maxLength={200} required value={values.region} onChange={(event) => setValues({ ...values, region: event.target.value })} />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input className="mt-1" type="checkbox" required checked={values.emailConsent} onChange={(event) => setValues({ ...values, emailConsent: event.target.checked })} />
            <span>{en ? 'I agree to be contacted by email about this artisan registration request.' : 'J’accepte d’être recontacté par email au sujet de cette demande d’inscription artisan.'}</span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input className="mt-1" type="checkbox" checked={values.whatsappOptIn} onChange={(event) => setValues({ ...values, whatsappOptIn: event.target.checked })} />
            <span>{en ? 'I agree to receive the invitation on WhatsApp too (optional).' : 'J’accepte aussi de recevoir l’invitation par WhatsApp (facultatif).'}</span>
          </label>
          {values.whatsappOptIn && (
            <label className="block text-sm font-medium">
              {en ? 'WhatsApp number' : 'Numéro WhatsApp'}
              <input className="field mt-1" type="tel" autoComplete="tel" maxLength={32} required value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} />
            </label>
          )}
          <p className="text-xs text-stone-500">
            {en
              ? <>Your details are shared with an administrator for review. WhatsApp is used only if you opt in; this form does not create an account. Read our <Link className="underline" href="/confidentialite">privacy information</Link>.</>
              : <>Vos informations sont transmises à l’administrateur pour examen. WhatsApp ne sera utilisé qu’avec votre accord ; ce formulaire ne crée pas de compte. Consultez nos <Link className="underline" href="/confidentialite">informations de confidentialité</Link>.</>}
          </p>
          <button type="submit" disabled={busy} className="w-full rounded-md bg-stone-900 px-4 py-3 font-medium text-white disabled:opacity-50">
            {busy ? (en ? 'Submitting…' : 'Envoi…') : (en ? 'Submit for review' : 'Envoyer pour examen')}
          </button>
        </form>
      )}
    </main>
  );
}
