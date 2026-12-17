'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { AdminAdvisor } from './AdminAdvisor';

const agentLabels: Record<string, { fr: string; en: string }> = {
  qualification: { fr: 'Qualification', en: 'Qualification' },
  distribution: { fr: 'Distribution', en: 'Distribution' },
  'follow-up': { fr: 'Suivi et relances', en: 'Follow-up' },
  prospecting: { fr: 'Prospection', en: 'Prospecting' },
};

export default function AdminAgentsPage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  const en = language === 'en';
  const router = useRouter();
  const { data, error, isLoading } = useSWR(user?.role === 'admin' ? 'admin-agent-metrics' : null, api.getAgentMetrics);

  useEffect(() => {
    if (ready && user?.role !== 'admin') router.replace('/');
  }, [ready, user, router]);

  if (!ready) return <p>{en ? 'Loading…' : 'Chargement…'}</p>;
  if (user?.role !== 'admin') return <p>{en ? 'Administrator access required.' : 'Accès administrateur requis.'}</p>;

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">{en ? 'Agent autonomy' : 'Autonomie des agents'}</h1>
        <p className="mt-2 text-stone-600">
          {en
            ? 'Rolling 30-day activity. The autonomous rate is completed actions executed automatically divided by recorded runs; it is not a quality score.'
            : 'Activité glissante sur 30 jours. Le taux d’autonomie correspond aux actions terminées automatiquement rapportées aux exécutions enregistrées ; ce n’est pas un score de qualité.'}
        </p>
        <p className="mt-1 text-sm text-stone-500">
          {data
            ? (en ? `Current mode: ${data.automationMode}.` : `Mode actuel : ${data.automationMode}.`)
            : null}
          {' '}
          {en
            ? 'Shadow records recommendations without sending; auto enables internal matching notifications and up to two internal reminders. Recruitment invitations and business briefs still require admin action.'
            : 'Shadow mesure les recommandations sans envoi ; auto active les notifications internes de mise en relation et jusqu’à deux relances. Les invitations de recrutement et briefs entreprise restent soumis à l’admin.'}
        </p>
        <p className="mt-1 text-sm text-stone-500">{en ? 'Prospecting analyses are initiated by an administrator on source records and company prospects. They never send messages or modify records, regardless of the automation mode.' : 'Les analyses de prospection sont déclenchées par un administrateur sur les fiches sources et prospects entreprises. Elles n’envoient aucun message et ne modifient aucune fiche, quel que soit le mode d’automatisation.'}</p>
      </header>
      <AdminAdvisor en={en} />
      {error && <p role="alert" className="rounded-md bg-red-50 p-4 text-red-700">{error.message}</p>}
      {isLoading && <p>{en ? 'Loading metrics…' : 'Chargement des métriques…'}</p>}
      {!isLoading && !data?.agents.length && <p className="rounded-lg border border-stone-200 bg-stone-50 p-5 text-stone-600">{en ? 'No agent runs have been recorded in the last 30 days.' : 'Aucune exécution d’agent enregistrée sur les 30 derniers jours.'}</p>}
      <section className="grid gap-4 md:grid-cols-3">
        {data?.agents.map((item) => (
          <article key={item.agent} className="space-y-3 rounded-lg border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold">{agentLabels[item.agent]?.[en ? 'en' : 'fr'] ?? item.agent}</h2>
            <p className="text-4xl font-semibold text-amber-800">{item.autonomousRate}%</p>
            <p className="text-sm text-stone-600">{en ? 'autonomous completion rate' : 'taux de réalisation autonome'}</p>
            <dl className="space-y-1 border-t border-stone-100 pt-3 text-sm">
              <div className="flex justify-between gap-2"><dt>{en ? 'Recorded runs' : 'Exécutions enregistrées'}</dt><dd>{item.runs}</dd></div>
              <div className="flex justify-between gap-2"><dt>{en ? 'Automatic executions' : 'Exécutions automatiques'}</dt><dd>{item.automatic}</dd></div>
              <div className="flex justify-between gap-2"><dt>{en ? 'Completed automatically' : 'Terminées automatiquement'}</dt><dd>{item.automaticCompleted}</dd></div>
              <div className="flex justify-between gap-2"><dt>{en ? 'Needs review / information' : 'À revoir / à compléter'}</dt><dd>{item.reviewRequired}</dd></div>
            </dl>
          </article>
        ))}
      </section>
    </main>
  );
}
