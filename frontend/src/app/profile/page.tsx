'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import type { Service, Shop, User } from '@/lib/types';
import { GeographyFields } from '@/components/GeographyFields';
import { parseFormalizationDocumentUrls } from '@/lib/formalization';
import { CompanyProfile } from './CompanyProfile';

const FORMALIZATION_QUESTIONS = [
  { field: 'hasRccm', fr: 'Disposez-vous d’un RCCM ?', en: 'Do you have an RCCM registration?' },
  { field: 'hasNiu', fr: 'Disposez-vous d’un NIU ?', en: 'Do you have a tax identification number (NIU)?' },
  { field: 'hasProfessionalArtisanCard', fr: 'Disposez-vous d’une Carte Professionnelle d’Artisan ?', en: 'Do you have a Professional Artisan Card?' },
  { field: 'hasProfessionalAccount', fr: 'Disposez-vous d’un compte bancaire ou Mobile Money professionnel ?', en: 'Do you have a professional bank or Mobile Money account?' },
  { field: 'hasFixedWorkshop', fr: 'Exercez-vous dans un atelier ou local fixe ?', en: 'Do you work from a fixed workshop or premises?' },
] as const;

function ShopPaymentForm({ shop, language }: { shop: Shop; language: 'fr' | 'en' }) {
  const english = language === 'en';
  const [momoNumber, setMomoNumber] = useState(shop.momoNumber ?? shop.mobileMoneyNumber ?? '');
  const [orangeMoneyNumber, setOrangeMoneyNumber] = useState(shop.orangeMoneyNumber ?? shop.mobileMoneyNumber ?? '');
  const [provider, setProvider] = useState<'momo' | 'orange_money' | 'both'>(shop.mobileMoneyProvider ?? 'both');
  const [deliveryMethods, setDeliveryMethods] = useState<('workshop' | 'home' | 'carrier')[]>(shop.deliveryMethods?.length ? shop.deliveryMethods : [shop.deliveryMode]);
  const [availability, setAvailability] = useState<'available' | 'busy' | 'unavailable'>(shop.availability ?? 'available');
  const [geography, setGeography] = useState({ city: shop.city ?? '', district: shop.district ?? '', neighborhood: shop.neighborhood ?? '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      if ((provider === 'momo' || provider === 'both') && !momoNumber.trim()) throw new Error(english ? 'A MoMo number is required.' : 'Le numéro MoMo est requis.');
      if ((provider === 'orange_money' || provider === 'both') && !orangeMoneyNumber.trim()) throw new Error(english ? 'An Orange Money number is required.' : 'Le numéro Orange Money est requis.');
      await api.updateShop(shop.id, { ...geography, mobileMoneyNumber: momoNumber.trim() || orangeMoneyNumber.trim(), momoNumber: momoNumber.trim(), orangeMoneyNumber: orangeMoneyNumber.trim(), mobileMoneyProvider: provider, deliveryMethods, availability });
      setNotice(english ? 'Shop settings updated.' : 'Paramètres de la boutique mis à jour.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : (english ? 'Could not update shop settings.' : 'Impossible de mettre à jour la boutique.'));
    } finally {
      setSaving(false);
    }

  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
      <div>
        <h2 className="font-semibold text-stone-900">{english ? `Shop payments: ${shop.name}` : `Paiements de la boutique : ${shop.name}`}</h2>
        <p className="mt-1 text-sm text-stone-600">{english ? 'Choose the payment methods accepted by this shop.' : 'Choisissez les moyens de paiement acceptés par cette boutique.'}</p>
      </div>
      <GeographyFields value={geography} onChange={setGeography} language={language} />
      <div>
        <p className="block text-sm font-medium text-stone-700">{english ? 'Accepted delivery methods' : 'Modes de livraison acceptés'}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {([
            ['workshop', english ? 'Workshop pickup' : "Retrait à l'atelier"],
            ['home', english ? 'Home delivery' : 'Livraison à domicile'],
            ['carrier', english ? 'Carrier' : 'Transporteur'],
          ] as const).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 rounded-md border border-stone-200 p-3 text-sm">
              <input type="checkbox" checked={deliveryMethods.includes(value)} onChange={() => setDeliveryMethods((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} />
              {label}
            </label>
          ))}
        </div>
        {!deliveryMethods.length ? <p className="mt-1 text-xs text-red-700">{english ? 'Select at least one delivery method.' : 'Sélectionnez au moins un mode de livraison.'}</p> : null}
      </div>
      <div>
        {provider === 'momo' || provider === 'both' ? <div><label htmlFor={`shop-momo-${shop.id}`} className="block text-sm font-medium text-stone-700">Numéro MoMo</label><input id={`shop-momo-${shop.id}`} required value={momoNumber} onChange={(event) => setMomoNumber(event.target.value)} placeholder="+237..." className="field mt-1" /></div> : null}
        {provider === 'orange_money' || provider === 'both' ? <div className="mt-3"><label htmlFor={`shop-orange-${shop.id}`} className="block text-sm font-medium text-stone-700">Numéro Orange Money</label><input id={`shop-orange-${shop.id}`} required value={orangeMoneyNumber} onChange={(event) => setOrangeMoneyNumber(event.target.value)} placeholder="+237..." className="field mt-1" /></div> : null}
      </div>
      <div>
        <label htmlFor={`shop-availability-${shop.id}`} className="block text-sm font-medium text-stone-700">{english ? 'Availability shown to customers' : 'Disponibilité affichée aux clients'}</label>
        <select id={`shop-availability-${shop.id}`} value={availability} onChange={(event) => setAvailability(event.target.value as typeof availability)} className="field mt-1">
          <option value="available">{english ? 'Available for new projects' : 'Disponible pour de nouveaux projets'}</option>
          <option value="busy">{english ? 'Limited availability' : 'Peu de disponibilité en ce moment'}</option>
          <option value="unavailable">{english ? 'Currently unavailable' : 'Indisponible actuellement'}</option>
        </select>
      </div>
      <div>
        <label htmlFor={`shop-provider-${shop.id}`} className="block text-sm font-medium text-stone-700">{english ? 'Accepted payment methods' : 'Moyens acceptés'}</label>
        <select id={`shop-provider-${shop.id}`} value={provider} onChange={(event) => setProvider(event.target.value as typeof provider)} className="field mt-1">
          <option value="both">{english ? 'MoMo and Orange Money' : 'MoMo et Orange Money'}</option>
          <option value="momo">{english ? 'MoMo only' : 'MoMo uniquement'}</option>
          <option value="orange_money">{english ? 'Orange Money only' : 'Orange Money uniquement'}</option>
        </select>
      </div>
      {notice ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p> : null}
      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={saving || !deliveryMethods.length} className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60">{saving ? (english ? 'Saving…' : 'Enregistrement…') : (english ? 'Save settings' : 'Enregistrer les paramètres')}</button>
    </form>
  );
}

function ChangePasswordForm({ language }: { language: 'fr' | 'en' }) {
  const { t } = useLanguage();
  const english = language === 'en';
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      if (newPassword !== confirmPassword) {
        throw new Error(t('profile_password_mismatch'));
      }
      if (newPassword.length < 8) {
        throw new Error(english ? 'The new password must be at least 8 characters long.' : 'Le nouveau mot de passe doit comporter au moins 8 caractères.');
      }
      await api.changePassword(currentPassword, newPassword);
      setNotice(t('profile_password_success'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (saveError) {
      setError(saveError instanceof ApiError || saveError instanceof Error ? saveError.message : (english ? 'Could not update the password.' : 'Impossible de mettre à jour le mot de passe.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 p-6 text-left"
      >
        <div>
          <h2 className="font-semibold text-stone-900">{t('profile_password_title')}</h2>
          <p className="mt-1 text-sm text-stone-600">{t('profile_password_subtitle')}</p>
        </div>
        <svg className={`h-5 w-5 shrink-0 text-stone-500 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open ? (
        <form onSubmit={save} className="space-y-4 border-t border-stone-200 p-6">
          <div>
            <label htmlFor="profile-current-password" className="block text-sm font-medium text-stone-700">{t('profile_password_current')}</label>
            <input id="profile-current-password" type="password" required autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="field mt-1" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-new-password" className="block text-sm font-medium text-stone-700">{t('profile_password_new')}</label>
              <input id="profile-new-password" type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="field mt-1" />
            </div>
            <div>
              <label htmlFor="profile-confirm-password" className="block text-sm font-medium text-stone-700">{t('profile_password_confirm')}</label>
              <input id="profile-confirm-password" type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="field mt-1" />
            </div>
          </div>
          {notice ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p> : null}
          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
          <button type="submit" disabled={saving} className="rounded-md bg-amber-700 px-5 py-2.5 font-medium text-white hover:bg-amber-800 disabled:opacity-60">{saving ? t('profile_password_saving') : t('profile_password_submit')}</button>
        </form>
      ) : null}
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { updateUser } = useAuth();
  const { t, language } = useLanguage();
  const english = language === 'en';
  const router = useRouter();
  const [name, setName] = useState(user.name ?? '');
  const [phone, setPhone] = useState(user.phone ?? '');
  const [whatsappPhone, setWhatsappPhone] = useState(user.whatsappPhone ?? user.phone ?? '');
  const [location, setLocation] = useState(user.location ?? '');
  const [profileGeography, setProfileGeography] = useState({ city: user.city ?? '', district: user.district ?? '', neighborhood: user.neighborhood ?? '' });
  const [bio, setBio] = useState(user.bio ?? '');
  const [bioSuggestion, setBioSuggestion] = useState('');
  const [suggestingBio, setSuggestingBio] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formalizationAnswers, setFormalizationAnswers] = useState({
    hasRccm: user.hasRccm ?? null,
    hasNiu: user.hasNiu ?? null,
    hasProfessionalArtisanCard: user.hasProfessionalArtisanCard ?? null,
    hasProfessionalAccount: user.hasProfessionalAccount ?? null,
    hasFixedWorkshop: user.hasFixedWorkshop ?? null,
  });
  const [savingFormalization, setSavingFormalization] = useState(false);
  const [formalizationNotice, setFormalizationNotice] = useState('');
  const [formalizationError, setFormalizationError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const { data: formalizationRecord, mutate: mutateFormalization } = useSWR(user.role === 'artisan' ? ['my-formalization', user.id] : null, api.myFormalization);
  const { data: shops, isLoading: shopsLoading } = useSWR<Shop[]>(user.role === 'artisan' ? ['profile-shops', user.id] : null, api.myShops);
  const { data: services } = useSWR<Service[]>(user.role === 'artisan' ? ['profile-services', user.id] : null, () => api.getMyServices());


  const suggestBio = async () => {
    setSuggestingBio(true);
    setError('');
    setNotice('');
    try {
      const categories = [...new Set([...(shops ?? []).map((shop) => shop.category), ...(services ?? []).map((service) => service.category)].filter((value): value is string => Boolean(value)))];
      const serviceNames = (services ?? []).map((service) => service.title).filter(Boolean);
      const context = [
        `Nom : ${name || 'non précisé'}`,
        `${language === 'en' ? 'Location' : 'Ville'}: ${location || shops?.find((shop) => shop.city)?.city || (language === 'en' ? 'not specified' : 'non précisée')}`,
        `${language === 'en' ? 'Trades' : 'Métiers'}: ${categories.join(', ') || (language === 'en' ? 'to specify' : 'à préciser')}`,
        `${language === 'en' ? 'Services' : 'Services'}: ${serviceNames.join(', ') || (language === 'en' ? 'to specify' : 'à préciser')}`,
        `${language === 'en' ? 'Current description' : 'Description actuelle'}: ${bio || (language === 'en' ? 'none' : 'aucune')}`,
      ].join('\n');
      const result = await api.assistantGenerate({
        task: 'presentation',
        input: language === 'en'
          ? `Write a public profile description for this artisan, under 150 words. Mention only skills and services confirmed below. Do not invent experience, certifications, or years in business. ${bio ? 'Improve the existing description without adding facts.' : 'If details are missing, stay general and mark what should be completed.'}`
          : `Rédige une description pour le profil public de cet artisan. Limite-la à 150 mots. Mets en avant uniquement les savoir-faire et services confirmés par les informations ci-dessous. N’invente ni expérience, ni certification, ni ancienneté. ${bio ? 'Améliore la description existante sans ajouter de faits.' : 'Si les informations sont insuffisantes, reste général et indique les éléments à compléter.'}`,
        context,
        language,
      });
      setBioSuggestion(result.content);
    } catch (suggestionError) {
      setError(suggestionError instanceof ApiError ? suggestionError.message : (english ? 'Could not prepare a bio suggestion.' : 'Impossible de préparer une suggestion de description.'));
    } finally {
      setSuggestingBio(false);
    }
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const updated = await api.updateProfile(user.id, { ...profileGeography, name: name.trim(), phone: phone.trim(), whatsappPhone: whatsappPhone.trim(), location: location.trim(), bio: bio.trim() });
      updateUser(updated);
      setNotice(english ? 'Profile updated successfully.' : 'Profil mis à jour avec succès.');
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : (english ? 'Could not update the profile.' : 'Impossible de mettre à jour le profil.'));
    } finally {
      setSaving(false);
    }
  };

  const saveFormalization = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingFormalization(true);
    setFormalizationNotice('');
    setFormalizationError('');
    try {
      const updated = await api.updateArtisanFormalization(formalizationAnswers);
      updateUser(updated);
      setFormalizationNotice(english ? 'Formalization information updated.' : 'Informations de formalisation mises à jour.');
    } catch (saveError) {
      setFormalizationError(saveError instanceof ApiError ? saveError.message : (english ? 'Could not update formalization information.' : 'Impossible de mettre à jour les informations de formalisation.'));
    } finally {
      setSavingFormalization(false);
    }
  };

  const coreFormalizationAnswers = [
    formalizationAnswers.hasRccm,
    formalizationAnswers.hasNiu,
    formalizationAnswers.hasProfessionalArtisanCard,
  ];
  const formalizationStatus = formalizationRecord?.status === 'approved'
    ? (english ? 'Certified' : 'Certifié')
    : coreFormalizationAnswers.every((answer) => answer === true)
      ? (english ? 'Formalized' : 'Formalisé')
      : formalizationRecord && ['submitted', 'in_review'].includes(formalizationRecord.status) || coreFormalizationAnswers.some((answer) => answer === true)
        ? (english ? 'In progress' : 'En cours de formalisation')
        : coreFormalizationAnswers.every((answer) => answer === false)
          ? (english ? 'Informal' : 'Informel')
          : (english ? 'Not provided' : 'Non renseigné');

  const uploadAvatar = async (file: File) => {
    setUploadingAvatar(true);
    setNotice('');
    setError('');
    try {
      const result = await api.uploadAvatar(file);
      setAvatarUrl(result.avatarUrl);
      updateUser({ avatarUrl: result.avatarUrl });
      setNotice(english ? 'Profile photo updated.' : 'Photo de profil mise à jour.');
    } catch (uploadError) {
      setError(uploadError instanceof ApiError ? uploadError.message : (english ? 'Could not upload this photo.' : 'Impossible de téléverser cette photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };


  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-wide text-amber-700">ArtisanConnect</p>
        <h1 className="mt-1 text-3xl font-semibold text-stone-900">{t('profile_title')}</h1>
        <p className="mt-2 text-stone-600">{t('profile_subtitle')}</p>
      </header>
      <form onSubmit={save} className="space-y-5 rounded-lg border border-stone-200 bg-white p-6">
        <div>
          <label htmlFor="profile-avatar" className="block text-sm font-medium text-stone-700">{t('profile_photo')}</label>
          <div className="mt-2 flex items-center gap-4">
            {avatarUrl ? <Image src={avatarUrl} alt={t('profile_photo_alt', { name })} width={80} height={80} unoptimized className="h-20 w-20 rounded-full object-cover" /> : <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-2xl font-semibold text-amber-800" aria-hidden>{name.charAt(0).toUpperCase()}</div>}
            <div>
              <input id="profile-avatar" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingAvatar} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); }} className="block w-full text-sm text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-amber-700 file:px-3 file:py-2 file:font-medium file:text-white hover:file:bg-amber-800" />
              <p className="mt-1 text-xs text-stone-500">{t('profile_photo_help')}</p>
            </div>
          </div>
        </div>
        <div>
          <label htmlFor="profile-name" className="block text-sm font-medium text-stone-700">{t('profile_name')}</label>
          <input id="profile-name" required value={name} onChange={(event) => setName(event.target.value)} className="field mt-1" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-phone" className="block text-sm font-medium text-stone-700">{t('profile_phone')}</label>
            <input id="profile-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+237... ou +33..." className="field mt-1" />
          </div>
          <div>
            <label htmlFor="profile-whatsapp" className="block text-sm font-medium text-stone-700">{t('profile_whatsapp')}</label>
            <input id="profile-whatsapp" type="tel" value={whatsappPhone} onChange={(event) => setWhatsappPhone(event.target.value)} placeholder="+237... ou +33..." className="field mt-1" />
          </div>
        </div>
        <p className="-mt-2 text-xs text-stone-500">{t('profile_whatsapp_help')}</p>
        <div>
          <label htmlFor="profile-location" className="block text-sm font-medium text-stone-700">{t('profile_location')}</label>
          <input id="profile-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Douala, Cameroun" className="field mt-1" />
        </div>
        {user.role === 'artisan' ? <GeographyFields value={profileGeography} onChange={setProfileGeography} language={language} /> : null}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="profile-bio" className="block text-sm font-medium text-stone-700">{t('profile_bio')}</label>
            {user.role === 'artisan' ? <button type="button" disabled={suggestingBio} onClick={() => void suggestBio()} className="rounded-md border border-amber-700 px-3 py-1.5 text-sm font-medium text-amber-800 disabled:opacity-50">{suggestingBio ? (english ? 'Preparing…' : 'Préparation…') : (english ? 'Suggest a bio with AI' : 'Suggérer une description avec l’IA')}</button> : null}
          </div>
          <textarea id="profile-bio" rows={5} value={bio} onChange={(event) => setBio(event.target.value)} placeholder={t('profile_bio_placeholder')} className="field mt-1" />
          {user.role === 'artisan' ? <p className="mt-1 text-xs text-stone-500">{english ? 'This is a draft. Review it and apply it yourself.' : 'La suggestion est un brouillon : vérifiez-la et appliquez-la vous-même.'}</p> : null}
          {bioSuggestion ? <div className="mt-3 space-y-3 rounded-md border border-amber-200 bg-amber-50 p-4"><p className="whitespace-pre-wrap text-sm text-stone-800">{bioSuggestion}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setBio(bioSuggestion); setBioSuggestion(''); }} className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800">{english ? 'Use this suggestion' : 'Utiliser cette suggestion'}</button><button type="button" onClick={() => setBioSuggestion('')} className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700">{english ? 'Dismiss' : 'Ignorer'}</button></div></div> : null}
        </div>
        {notice ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p> : null}
        {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={saving} className="rounded-md bg-amber-700 px-5 py-2.5 font-medium text-white hover:bg-amber-800 disabled:opacity-60">{saving ? t('profile_saving') : t('profile_save')}</button>
          <button type="button" onClick={() => router.back()} className="rounded-md border border-stone-300 px-5 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50">{t('profile_back')}</button>
        </div>
      </form>
      {user.role === 'company' ? <CompanyProfile userId={user.id} language={language} /> : null}
      {user.role === 'artisan' ? (
        <form onSubmit={saveFormalization} className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          <div>
            <h2 className="text-xl font-semibold text-stone-900">{english ? 'Formalization status' : 'Statut de formalisation'}</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Current status' : 'Statut actuel'} : <strong>{formalizationStatus}</strong></p>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Answer these questions to help track your formalization progress.' : 'Répondez à ces questions pour suivre votre niveau de formalisation.'}</p>
          </div>
          {FORMALIZATION_QUESTIONS.map(({ field, fr, en }) => (
            <label key={field} htmlFor={`formalization-${field}`} className="block text-sm font-medium text-stone-700">
              {english ? en : fr}
              <select
                id={`formalization-${field}`}
                value={formalizationAnswers[field] === null ? '' : String(formalizationAnswers[field])}
                onChange={(event) => setFormalizationAnswers((current) => ({
                  ...current,
                  [field]: event.target.value === '' ? null : event.target.value === 'true',
                }))}
                className="field mt-1"
              >
                <option value="">{english ? 'Not provided' : 'Non renseigné'}</option>
                <option value="true">{english ? 'Yes' : 'Oui'}</option>
                <option value="false">{english ? 'No' : 'Non'}</option>
              </select>
            </label>
          ))}
          <FormalizationDocuments key={formalizationRecord?.documentsUrl ?? 'empty'} initialUrls={formalizationRecord?.documentsUrl} language={language} onUpdated={mutateFormalization} />
          {formalizationNotice ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{formalizationNotice}</p> : null}
          {formalizationError ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{formalizationError}</p> : null}
          <button type="submit" disabled={savingFormalization} className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60">
            {savingFormalization ? (english ? 'Saving…' : 'Enregistrement…') : (english ? 'Save formalization status' : 'Enregistrer le statut')}
          </button>
        </form>
      ) : null}
      <ChangePasswordForm language={language} />
      {user.role === 'artisan' ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-stone-900">{english ? 'Shop settings' : 'Paramètres des boutiques'}</h2>
            <p className="mt-1 text-sm text-stone-600">{english ? 'Update the Mobile Money number and payment methods accepted by each shop.' : 'Modifiez le numéro Mobile Money et les moyens de paiement acceptés par chaque boutique.'}</p>
          </div>
          {shopsLoading ? <p className="rounded-md border border-stone-200 bg-white p-4 text-sm text-stone-600">{english ? 'Loading shops…' : 'Chargement des boutiques…'}</p> : null}
          {!shopsLoading && !shops?.length ? <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{english ? 'No shop is linked to this profile yet. Create a shop to configure its payments.' : 'Aucune boutique n’est encore associée à ce profil. Créez une boutique pour configurer ses paiements.'}</p> : null}
          {shops?.map((shop) => <ShopPaymentForm key={shop.id} shop={shop} language={language} />)}
        </section>
      ) : null}
    </div>
  );
}

function FormalizationDocuments({ initialUrls, language, onUpdated }: {
  initialUrls?: string | null;
  language: 'fr' | 'en';
  onUpdated: () => Promise<unknown>;
}) {
  const english = language === 'en';
  const [documentUrls, setDocumentUrls] = useState(() => parseFormalizationDocumentUrls(initialUrls));
  const [uploading, setUploading] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const save = async (urls: string[]) => {
    setUploading('saving');
    setNotice('');
    setError('');
    try {
      await api.updateMyFormalizationDocuments(urls);
      setDocumentUrls(urls);
      await onUpdated();
      setNotice(english ? 'Formalization documents updated.' : 'Pièces de formalisation mises à jour.');
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : (english ? 'Could not update formalization documents.' : 'Impossible de mettre à jour les pièces de formalisation.'));
    } finally {
      setUploading(null);
    }
  };

  const upload = async (file: File, replaceIndex?: number) => {
    setUploading(replaceIndex === undefined ? 'add' : `replace-${replaceIndex}`);
    setNotice('');
    setError('');
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error(english ? 'The file exceeds the 10 MB limit.' : 'Le fichier dépasse la limite de 10 Mo.');
      const result = await api.uploadFormalizationDocuments([file]);
      const uploadedUrl = result.documentUrls[0];
      if (!uploadedUrl) throw new Error(english ? 'The document upload returned no URL.' : 'Le téléversement n’a retourné aucune URL.');
      const next = replaceIndex === undefined
        ? [...documentUrls, uploadedUrl]
        : documentUrls.map((url, index) => index === replaceIndex ? uploadedUrl : url);
      await save(next);
    } catch (uploadError) {
      setError(uploadError instanceof ApiError || uploadError instanceof Error
        ? uploadError.message
        : (english ? 'Could not upload this document.' : 'Impossible de téléverser cette pièce.'));
      setUploading(null);
    }
  };

  return (
    <div className="space-y-3 border-t border-stone-200 pt-4">
      <div>
        <h3 className="text-sm font-semibold text-stone-900">{english ? 'Formalization documents (optional)' : 'Pièces de formalisation (facultatives)'}</h3>
        <p className="mt-1 text-xs text-stone-500">{english ? 'These documents are shared with the formalization workflow. You can add or replace them here.' : 'Ces pièces sont utilisées par le parcours de formalisation. Vous pouvez les ajouter ou les remplacer ici.'}</p>
      </div>
      {documentUrls.map((url, index) => (
        <div key={url} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-stone-50 px-3 py-3">
          <a href={url} target="_blank" rel="noreferrer" className="truncate text-sm text-amber-800 underline">{english ? 'Document' : 'Pièce'} {index + 1}</a>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700">
              {uploading === `replace-${index}` ? (english ? 'Replacing…' : 'Modification…') : (english ? 'Replace' : 'Modifier')}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading !== null} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file, index); event.target.value = ''; }} className="sr-only" />
            </label>
            <button type="button" disabled={uploading !== null} onClick={() => void save(documentUrls.filter((_, itemIndex) => itemIndex !== index))} className="text-xs text-red-700 disabled:opacity-50">{english ? 'Remove' : 'Supprimer'}</button>
          </div>
        </div>
      ))}
      {!documentUrls.length ? <p className="text-xs text-stone-500">{english ? 'No formalization document has been added.' : 'Aucune pièce de formalisation ajoutée.'}</p> : null}
      {documentUrls.length < 5 ? (
        <label className="inline-block cursor-pointer rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
          {uploading === 'add' ? (english ? 'Adding…' : 'Ajout…') : (english ? 'Add a document' : 'Ajouter une pièce')}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading !== null} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} className="sr-only" />
        </label>
      ) : null}
      {notice ? <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p> : null}
      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export default function ProfilePage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  if (!ready) return <p className="text-stone-600">{language === 'en' ? 'Loading…' : 'Chargement…'}</p>;
  if (!user) return <p className="text-stone-600">{language === 'en' ? 'Sign in to edit your profile.' : 'Connectez-vous pour modifier votre profil.'}</p>;
  return <ProfileForm key={user.id} user={user} />;
}