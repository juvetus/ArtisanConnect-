'use client';

import Link from 'next/link';
import useSWR from 'swr';
import { api } from '@/lib/api';

export function CompanyProfile({ userId, language }: { userId: string; language: 'fr' | 'en' }) {
  const en = language === 'en';
  const { data, error, mutate } = useSWR(['my-companies', userId], api.myCompanies, { refreshInterval: 30000 });

  return <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
    <h2 className="text-xl font-semibold text-stone-900">{en ? 'My company affiliations' : 'Mes rattachements entreprise'}</h2>
    <p className="text-sm text-stone-600">{en ? 'Affiliations are verified and managed by an administrator. An active agreement does not by itself grant access to a notice.' : 'Les rattachements sont vérifiés et gérés par l’administration. Un accord actif ne donne pas à lui seul accès aux détails d’un avis.'}</p>
    {error && <p role="alert" className="text-sm text-red-700">{error.message}</p>}
    {!data && !error && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
    {!error && data?.length === 0 && <p className="text-sm text-stone-600">{en ? 'No company affiliation has been verified. Contact the administration.' : 'Aucun rattachement entreprise vérifié. Contactez l’administration.'}</p>}
    {!error && data?.map((company) => <article key={company.prospectId} className="rounded border border-stone-200 p-3 text-sm">
      <h3 className="font-semibold">{company.companyName}</h3>
      <p>{en ? 'Affiliation verified' : 'Rattachement vérifié'} : {new Date(company.linkedAt).toLocaleDateString(en ? 'en-GB' : 'fr-FR')}</p>
      <p>{company.hasActiveAgreement ? (en ? 'An active agreement is recorded.' : 'Un accord actif est enregistré.') : (en ? 'No active agreement is recorded.' : 'Aucun accord actif n’est enregistré.')}</p>
    </article>)}
    <div className="flex flex-wrap gap-4 text-sm">
      <button type="button" onClick={() => void mutate()} className="text-amber-800 underline">{en ? 'Refresh' : 'Actualiser'}</button>
      <Link href="/opportunities" className="text-amber-800 underline">{en ? 'View opportunities' : 'Consulter les opportunités'}</Link>
      <Link href="/contact" className="text-amber-800 underline">{en ? 'Contact administration' : 'Contacter l’administration'}</Link>
    </div>
  </section>;
}
