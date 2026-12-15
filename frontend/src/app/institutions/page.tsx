'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { useLanguage } from '@/lib/language-context';
import { api } from '@/lib/api';

const benefitIcons = ['◈', '↗', '▣'];

export default function InstitutionsPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    organizationName: '',
    contactName: '',
    email: '',
    phone: '',
    city: '',
    district: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const benefits = [
    ['institutions_benefit_visibility_title', 'institutions_benefit_visibility_desc'],
    ['institutions_benefit_tracking_title', 'institutions_benefit_tracking_desc'],
    ['institutions_benefit_impact_title', 'institutions_benefit_impact_desc'],
  ] as const;
  const steps = [
    'institutions_step_1',
    'institutions_step_2',
    'institutions_step_3',
    'institutions_step_4',
  ] as const;

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <section className="overflow-hidden rounded-xl bg-stone-900 text-white">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="px-6 py-12 lg:px-10 lg:py-16">
            <p className="text-sm font-semibold uppercase tracking-wide text-amber-300">{t('institutions_badge')}</p>
            <h1 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight md:text-5xl">{t('institutions_title')}</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-stone-200">{t('institutions_subtitle')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="#partnership-request" className="rounded-lg bg-amber-600 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-700">
                {t('institutions_join')}
              </Link>
              <Link href="/contact" className="rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">
                {t('institutions_contact')}
              </Link>
            </div>
          </div>
          <div className="relative flex min-h-72 items-center justify-center overflow-hidden bg-stone-950 p-2 lg:min-h-full" role="img" aria-label="Partenariat entre institutions, ONG et artisans camerounais pour le développement de l’artisanat">
            <div className="relative w-full max-w-[42rem]">
              <Image src="/images/partenaire.png" alt="Partenariat entre institutions, ONG et artisans camerounais pour le développement de l’artisanat" width={1536} height={1024} className="block max-h-[34rem] w-full object-contain" />
              <span aria-hidden className="pointer-events-none absolute right-[1%] top-[1%] h-[8%] w-[17%] rounded-full bg-stone-900/95" />
            </div>
          </div>
        </div>
      </section>

      <p className="mx-auto max-w-3xl text-center text-lg font-medium leading-8 text-stone-700">{t('institutions_proof')}</p>

      <section className="space-y-5">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-amber-700">ArtisanConnect</p>
          <h2 className="mt-1 text-3xl font-semibold text-stone-900">{t('institutions_benefits_title')}</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {benefits.map(([titleKey, descriptionKey], index) => (
            <article key={titleKey} className="rounded-lg border border-stone-200 bg-white p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-xl text-amber-800" aria-hidden>{benefitIcons[index]}</span>
              <h3 className="mt-5 text-lg font-semibold text-stone-900">{t(titleKey)}</h3>
              <p className="mt-2 text-sm leading-6 text-stone-600">{t(descriptionKey)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-8 rounded-xl border border-stone-200 bg-white p-6 lg:grid-cols-[0.85fr_1.15fr] lg:p-8">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-amber-700">4 étapes</p>
          <h2 className="mt-2 text-2xl font-semibold text-stone-900">{t('institutions_how_title')}</h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2">
          {steps.map((stepKey, index) => (
            <li key={stepKey} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">{index + 1}</span>
              <span className="pt-1 text-sm font-medium leading-6 text-stone-700">{t(stepKey)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-6 rounded-xl bg-amber-50 p-6 lg:grid-cols-[1fr_auto] lg:items-center lg:p-8">
        <div>
          <h2 className="text-2xl font-semibold text-stone-900">{t('institutions_audience_title')}</h2>
          <p className="mt-2 max-w-3xl leading-7 text-stone-700">{t('institutions_audience_desc')}</p>
        </div>
        <Link href="/contact" className="rounded-lg bg-stone-900 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-stone-800">
          {t('institutions_contact')}
        </Link>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-6 text-center lg:p-10">
        <h2 className="text-2xl font-semibold text-stone-900">{t('institutions_final_title')}</h2>
        <p className="mx-auto mt-3 max-w-2xl leading-7 text-stone-600">{t('institutions_final_desc')}</p>
        <Link href="#partnership-request" className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-800">
          {t('institutions_join')}
        </Link>
      </section>

      <section id="partnership-request" className="rounded-xl border border-stone-200 bg-white p-6 lg:p-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-wide text-amber-700">Demande de partenariat</p>
          <h2 className="mt-2 text-2xl font-semibold text-stone-900">Demander à devenir partenaire ArtisanConnect</h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">Cette demande est examinée par l’équipe ArtisanConnect. Aucun compte institution n’est créé automatiquement.</p>
        </div>
        <form
          className="mt-6 grid gap-4 md:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            setSubmitting(true);
            setNotice('');
            setError('');
            try {
              const result = await api.createPartnershipRequest({
                ...form,
                phone: form.phone || undefined,
                city: form.city || undefined,
                district: form.district || undefined,
              });
              setNotice(result.message);
              setForm({ organizationName: '', contactName: '', email: '', phone: '', city: '', district: '', message: '' });
            } catch (submitError) {
              setError(submitError instanceof Error ? submitError.message : 'Impossible d’envoyer la demande.');
            } finally {
              setSubmitting(false);
            }
          }}
        >
          <label className="block text-sm font-medium text-stone-700">Nom de l’organisation *
            <input required value={form.organizationName} onChange={(event) => setForm({ ...form, organizationName: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700">Nom du contact *
            <input required value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700">E-mail professionnel *
            <input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700">Téléphone / WhatsApp
            <input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700">Ville
            <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700">Arrondissement / zone
            <input value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-stone-700 md:col-span-2">Présentation du projet de partenariat *
            <textarea required minLength={30} rows={5} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} className="field mt-1" />
          </label>
          {notice ? <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800 md:col-span-2">{notice}</p> : null}
          {error ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 md:col-span-2">{error}</p> : null}
          <button disabled={submitting} className="rounded-lg bg-amber-700 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60 md:col-span-2 md:w-fit">
            {submitting ? 'Envoi…' : 'Envoyer la demande de partenariat'}
          </button>
        </form>
      </section>
    </div>
  );
}