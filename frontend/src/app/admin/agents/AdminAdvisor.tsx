'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

type Answer = Awaited<ReturnType<typeof api.askAdminAdvisor>>;

const questions = [
  { fr: 'Quels artisans et entreprises contacter en priorité ?', en: 'Which artisans and companies are a priority to contact?' },
  { fr: 'Quelles opportunités correspondent aux profils ?', en: 'Which opportunities match our profiles?' },
  { fr: 'Quels prospects intéressés attendent un suivi ?', en: 'Which interested prospects are awaiting follow-up?' },
  { fr: 'Quels messages WhatsApp sont à examiner ?', en: 'Which WhatsApp messages need review?' },
  { fr: 'Quels e-mails sont à examiner ?', en: 'Which emails need review?' },
];

export function AdminAdvisor({ en }: { en: boolean }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask(value: string) {
    setQuestion(value); setError(''); setAnswer(null); setBusy(true);
    try { setAnswer(await api.askAdminAdvisor(value)); }
    catch (err) { setError(err instanceof Error ? err.message : (en ? 'Request failed.' : 'Demande impossible.')); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-lg border border-amber-200 bg-white p-5">
    <h2 className="text-xl font-semibold">{en ? 'Local admin advisor' : 'Conseiller local de l’administration'}</h2>
    <p className="text-sm text-stone-700">{en
      ? 'Rule-based advice for the questions below, not a conversational AI. Analysis runs in the backend; nothing is sent to OpenAI. Recommendations never execute an action.'
      : 'Conseils par règles pour les questions ci-dessous, pas une IA conversationnelle. L’analyse se fait dans le backend ; rien n’est transmis à OpenAI. Aucune action n’est exécutée par le conseiller.'}</p>
    <div className="flex flex-wrap gap-2">
      {questions.map((item) => <button key={item.fr} type="button" disabled={busy} className="rounded border border-amber-700 px-3 py-2 text-sm text-amber-900 disabled:opacity-50" onClick={() => void ask(en ? item.en : item.fr)}>{en ? item.en : item.fr}</button>)}
    </div>
    <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <label className="min-w-60 flex-1 text-sm">{en ? 'Ask a supported question' : 'Poser une question prise en charge'}
        <input className="field mt-1" maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)} />
      </label>
      <button type="submit" disabled={busy || !question.trim()} className="self-end rounded bg-amber-700 px-4 py-2 text-white disabled:opacity-50">{en ? 'Ask' : 'Demander'}</button>
    </form>
    {busy && <p role="status">{en ? 'Preparing advice…' : 'Préparation des conseils…'}</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}
    {answer && <div className="space-y-3">
      <div className="rounded bg-amber-50 p-3 text-sm text-amber-950">
        <strong>{en ? 'Limits and checks' : 'Limites et vérifications'}</strong>
        <ul className="list-disc pl-5">{answer.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      </div>
      {!answer.items.length && <p>{en ? 'No matching records in the examined data.' : 'Aucun résultat dans les données examinées.'}</p>}
      {answer.items.map((item) => <article key={item.id} className="space-y-2 rounded border border-stone-200 p-3">
        <h3 className="font-semibold">{item.title}</h3>
        <ul className="list-disc whitespace-pre-wrap break-words pl-5 text-sm text-stone-700">{item.evidence.map((evidence, index) => <li key={`${item.id}-${index}`}>{evidence}</li>)}</ul>
        <p className="text-sm"><strong>{en ? 'Suggested action:' : 'Action proposée :'}</strong> {item.action}</p>
        <a href={item.href} {...(item.href.startsWith('https://mail.google.com/') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="text-sm text-amber-800 underline">{en ? 'Review source' : 'Examiner la source'}</a>
      </article>)}
    </div>}
  </section>;
}
