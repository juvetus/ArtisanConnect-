'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';

export default function WithdrawCompanyInterestPage() {
  const { language } = useLanguage();
  const en = language === 'en';
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function withdraw() {
    setBusy(true); setError('');
    try {
      await api.withdrawCompanyInterest(window.location.hash.slice(1));
      window.history.replaceState(null, '', window.location.pathname);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Withdrawal failed.' : 'Retrait impossible.'));
    } finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-xl space-y-4 px-4 py-10">
    <h1 className="text-2xl font-semibold">{en ? 'Withdraw contact permissions' : 'Retirer les accords de contact'}</h1>
    {done ? <p role="status">{en ? 'Your contact permissions have been withdrawn.' : 'Vos accords de contact ont été retirés.'}</p> : <>
      <p>{en ? 'This withdraws both WhatsApp and email permissions for this request.' : 'Cette action retire les accords WhatsApp et email de cette demande.'}</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} onClick={() => void withdraw()} className="rounded-md bg-stone-900 px-4 py-2 text-white disabled:opacity-50">{en ? 'Confirm withdrawal' : 'Confirmer le retrait'}</button>
    </>}
  </main>;
}
