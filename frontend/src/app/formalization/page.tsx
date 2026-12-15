'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { parseFormalizationDocumentUrls } from '@/lib/formalization';
import type { ArtisanFormalization, Service, Shop } from '@/lib/types';

function FormalizationForm({ data, onSubmitted }: {
  data: ArtisanFormalization | null;
  onSubmitted: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    businessName: data?.businessName ?? '',
    registrationNumber: data?.registrationNumber ?? '',
    taxId: data?.taxId ?? '',
  });
  const [documentUrls, setDocumentUrls] = useState(() => parseFormalizationDocumentUrls(data?.documentsUrl));
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');
    try {
      await api.submitFormalization({ ...form, documentsUrl: JSON.stringify(documentUrls) });
      setMessage(t('formalization_submitted_msg'));
      await onSubmitted();
    } catch (submitError) {
      setError(submitError instanceof ApiError ? submitError.message : (submitError instanceof Error ? submitError.message : t('formalization_docs_uploading')));
    } finally {
      setSubmitting(false);
    }
  };

  const uploadDocuments = async (files: File[]) => {
    if (!files.length) return;
    if (files.length + documentUrls.length > 5) {
      setMessage(t('formalization_docs_help'));
      return;
    }
    setUploadingDocuments(true);
    try {
      const result = await api.uploadFormalizationDocuments(files);
      setDocumentUrls((current) => [...current, ...result.documentUrls]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('formalization_docs_uploading'));
    } finally {
      setUploadingDocuments(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 rounded-lg border border-stone-200 bg-white p-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">{t('formalization_business_name')}</h2>
        <p className="mt-1 text-sm text-stone-600">{t('formalization_subtitle')}</p>
      </div>
      <label className="block text-sm font-medium">
        {t('formalization_business_name')}
        <input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="field mt-1" />
      </label>
      <label className="block text-sm font-medium">
        {t('formalization_reg_number')}
        <input value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} className="field mt-1" />
      </label>
      <label className="block text-sm font-medium">
        {t('formalization_tax_id')}
        <input value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} className="field mt-1" />
      </label>
      <div>
        <label htmlFor="formalization-documents" className="block text-sm font-medium">{t('formalization_docs_upload')}</label>
        <input id="formalization-documents" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploadingDocuments || documentUrls.length >= 5} onChange={(event) => { void uploadDocuments(Array.from(event.target.files ?? [])); event.target.value = ''; }} className="mt-1 block w-full rounded-md border border-amber-300 bg-amber-50 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-amber-700 file:px-3 file:py-2 file:font-medium file:text-white" />
        <p className="mt-1 text-xs text-stone-500">{uploadingDocuments ? t('formalization_docs_uploading') : t('formalization_docs_help')}</p>
        <div className="mt-2 space-y-1 text-sm text-stone-700">
          {documentUrls.length ? documentUrls.map((url, index) => (
            <div key={url} className="flex items-center justify-between gap-2 rounded-md bg-stone-50 px-3 py-2">
              <a href={url} target="_blank" rel="noreferrer" className="truncate text-amber-800 underline">{t('formalization_docs_upload')} {index + 1}</a>
              <button type="button" onClick={() => setDocumentUrls((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-xs text-red-700">{t('formalization_docs_remove')}</button>
            </div>
          )) : <p className="text-xs text-stone-500">{t('formalization_docs_empty')}</p>}
        </div>
      </div>
      {message && <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>}
      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button disabled={submitting} className="rounded-md bg-amber-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60">
        {submitting ? t('action_loading') : t('formalization_submit_btn')}
      </button>
    </form>
  );
}

export default function FormalizationPage() {
  const { user, ready } = useAuth();
  const { t, language } = useLanguage();
  const router = useRouter();
  const { data, mutate } = useSWR(user?.role === 'artisan' ? 'my-formalization' : null, api.myFormalization);
  const { data: shops } = useSWR<Shop[]>(user?.role === 'artisan' ? ['formalization-shops', user.id] : null, api.myShops);
  const { data: services } = useSWR<Service[]>(user?.role === 'artisan' ? ['formalization-services', user.id] : null, () => api.getMyServices());

  useEffect(() => { if (ready && user?.role !== 'artisan') router.replace('/'); }, [ready, user, router]);
  if (!ready || user?.role !== 'artisan') return <p className="text-stone-600">{t('action_loading')}</p>;

  const profile = data?.artisan;
  const profileLocation = [profile?.city, profile?.district, profile?.neighborhood, profile?.location].filter(Boolean).join(' · ');
  const categories = [...new Set([...(shops ?? []).map((shop) => shop.category), ...(services ?? []).map((service) => service.category)].filter((value): value is string => Boolean(value)))];
  const statusLabel = data?.status === 'approved'
    ? (language === 'en' ? 'Certified' : 'Certifié')
    : data?.status === 'in_review'
      ? (language === 'en' ? 'Under review' : 'En examen')
      : data?.status === 'submitted'
        ? (language === 'en' ? 'Submitted' : 'Soumis')
        : data?.status === 'rejected'
          ? (language === 'en' ? 'Correction requested' : 'Correction demandée')
          : (language === 'en' ? 'Draft' : 'Brouillon');

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="text-sm font-medium uppercase tracking-wide text-amber-700">{t('formalization_badge')}</p>
        <h1 className="mt-1 text-3xl font-semibold">{t('formalization_title')}</h1>
        <p className="mt-2 text-stone-600">{t('formalization_subtitle')}</p>
      </header>
      <section className="grid gap-4 rounded-lg border border-stone-200 bg-white p-5 sm:grid-cols-[1fr_220px]">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-amber-700">{language === 'en' ? 'Linked profile' : 'Profil lié'}</p>
          <h2 className="mt-1 text-xl font-semibold text-stone-900">{profile?.name || user.name}</h2>
          <p className="mt-1 text-sm text-stone-600">{profile?.email || user.email}</p>
          <div className="mt-3 grid gap-2 text-sm text-stone-700 sm:grid-cols-2">
            <p><strong>{language === 'en' ? 'Phone' : 'Téléphone'} :</strong> {profile?.phone || profile?.whatsappPhone || (language === 'en' ? 'Not provided' : 'Non renseigné')}</p>
            <p><strong>{language === 'en' ? 'Location' : 'Localisation'} :</strong> {profileLocation || (language === 'en' ? 'Not provided' : 'Non renseignée')}</p>
            <p><strong>{language === 'en' ? 'Trades' : 'Métiers'} :</strong> {categories.join(', ') || (language === 'en' ? 'Not provided' : 'Non renseignés')}</p>
            <p><strong>{language === 'en' ? 'Shops / services' : 'Boutiques / services'} :</strong> {(shops?.length ?? 0)} / {(services?.length ?? 0)}</p>
          </div>
          {profile?.bio ? <p className="mt-3 whitespace-pre-wrap text-sm text-stone-700">{profile.bio}</p> : null}
        </div>
        <div className="rounded-md bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-900">{language === 'en' ? 'Current status' : 'Statut actuel'} : {statusLabel}</p>
          <div className="mt-3 flex justify-between text-xs text-stone-600"><span>{t('formalization_progress')}</span><strong>{data?.progress ?? 0}%</strong></div>
          <div className="mt-2 h-2 rounded-full bg-white">
            <div className="h-2 rounded-full bg-amber-600" style={{ width: `${data?.progress ?? 0}%` }} />
          </div>
          {data?.institutionNotes ? <p className="mt-3 text-xs text-amber-900"><strong>{t('formalization_feedback')} :</strong> {data.institutionNotes}</p> : null}
        </div>
      </section>
      <section className="rounded-lg border border-stone-200 bg-stone-50 p-5">
        <h2 className="text-lg font-semibold text-stone-900">{language === 'en' ? 'What to prepare' : 'Ce que vous devez préparer'}</h2>
        <ol className="mt-3 grid gap-3 text-sm text-stone-700 sm:grid-cols-3">
          <li className="rounded-md bg-white p-3"><strong>1. {language === 'en' ? 'Activity' : 'Activité'}</strong><br />{language === 'en' ? 'Name, registration and tax ID.' : 'Nom, enregistrement et identifiant fiscal.'}</li>
          <li className="rounded-md bg-white p-3"><strong>2. {language === 'en' ? 'Documents' : 'Pièces'}</strong><br />{language === 'en' ? 'Optional RCCM, NIU, card or other proof.' : 'RCCM, NIU, carte ou autre preuve facultative.'}</li>
          <li className="rounded-md bg-white p-3"><strong>3. {language === 'en' ? 'Review' : 'Examen'}</strong><br />{language === 'en' ? 'An institution or the administrative team checks the dossier.' : 'Une institution ou l’équipe administrative examine le dossier.'}</li>
        </ol>
      </section>
      <FormalizationForm key={data?.updatedAt ?? 'new'} data={data ?? null} onSubmitted={mutate} />
    </div>
  );
}
