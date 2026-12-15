'use client';

import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { startTransition, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { PRODUCT_CATEGORIES, categoryGroups, categoryLabel } from '@/lib/categories';
import type { ShopType } from '@/lib/types';
import { GeographyFields } from '@/components/GeographyFields';
import { parseFormalizationDocumentUrls } from '@/lib/formalization';
const LocationPicker = dynamic(() => import('@/components/LocationPicker').then((module) => module.LocationPicker), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-md bg-stone-100" /> });

const SHOP_TYPES: ShopType[] = ['artisan', 'reseller', 'individual'];

export default function CreateShopPage() {
  const { user, ready } = useAuth();
  const { t, language } = useLanguage();
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [type, setType] = useState<ShopType>('artisan');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [market, setMarket] = useState('');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [mapMode, setMapMode] = useState(false);
  const locationRequest = useRef(0);
  const locationMap = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState('vannerie');
  const [isWomenLed, setIsWomenLed] = useState(false);
  const [isCooperative, setIsCooperative] = useState(false);
  const [momoNumber, setMomoNumber] = useState('');
  const [orangeMoneyNumber, setOrangeMoneyNumber] = useState('');
  const [mobileMoneyProvider, setMobileMoneyProvider] = useState<'momo' | 'orange_money' | 'both'>('momo');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [deliveryMethods, setDeliveryMethods] = useState<('workshop' | 'home' | 'carrier')[]>(['workshop', 'home']);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formalizationDocumentUrls, setFormalizationDocumentUrls] = useState<string[]>([]);
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const { mutate: mutateFormalization } = useSWR(user?.role === 'artisan' ? ['my-formalization', user.id] : null, api.myFormalization, {
    onSuccess: (record) => setFormalizationDocumentUrls(parseFormalizationDocumentUrls(record?.documentsUrl)),
  });

  useEffect(() => () => { locationRequest.current += 1; }, []);

  useEffect(() => () => { locationRequest.current += 1; }, []);

  useEffect(() => {
    if (ready && !user) router.push('/login');
    if (!user) return;
    startTransition(() => {
      setIsWomenLed(user.gender === 'female');
      setIsCooperative(user.gender === 'cooperative');
      if (user.whatsappPhone || user.phone) setWhatsappPhone(user.whatsappPhone ?? user.phone ?? '');
      setCity(user.city ?? '');
      setDistrict(user.district ?? '');
      setNeighborhood(user.neighborhood ?? '');
    });
  }, [ready, user, router]);

  const hasPaymentNumbers = mobileMoneyProvider === 'both'
    ? Boolean(momoNumber.trim() && orangeMoneyNumber.trim())
    : Boolean((mobileMoneyProvider === 'momo' ? momoNumber : orangeMoneyNumber).trim());
  const primaryMobileMoneyNumber = mobileMoneyProvider === 'orange_money' ? orangeMoneyNumber : momoNumber;
  const latitude = latitudeInput.trim() ? Number(latitudeInput.trim().replace(',', '.')) : null;
  const longitude = longitudeInput.trim() ? Number(longitudeInput.trim().replace(',', '.')) : null;
  const hasCoordinates = latitude !== null || longitude !== null;
  const validCoordinates = latitude !== null && longitude !== null
    && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
  const coordinatesError = hasCoordinates && !validCoordinates;

  const cancelLocationRequest = () => {
    locationRequest.current += 1;
    setLocating(false);
    setLocationError('');
    setLocationAccuracy(null);
  };

  const useCurrentLocation = () => {
    cancelLocationRequest();
    setMapMode(false);
    if (!navigator.geolocation) {
      setLocationError(t('shop_location_unavailable'));
      return;
    }
    const request = locationRequest.current;
    setLocating(true);
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (request !== locationRequest.current) return;
          setLocating(false);
          if (!Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90
            || !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180
            || !Number.isFinite(coords.accuracy) || coords.accuracy < 0) {
            setLocationError(t('shop_location_unavailable'));
            return;
          }
          setLatitudeInput(coords.latitude.toFixed(6));
          setLongitudeInput(coords.longitude.toFixed(6));
          setLocationAccuracy(Math.ceil(coords.accuracy));
        },
        (failure) => {
          if (request !== locationRequest.current) return;
          setLocating(false);
          setLocationError(t(failure.code === 1 ? 'shop_location_denied'
            : failure.code === 3 ? 'shop_location_timeout' : 'shop_location_unavailable'));
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    } catch {
      setLocating(false);
      setLocationError(t('shop_location_unavailable'));
    }
  };

  const saveFormalizationDocuments = async (urls: string[]) => {
    setUploadingDocuments(true);
    setError('');
    try {
      await api.updateMyFormalizationDocuments(urls);
      setFormalizationDocumentUrls(urls);
      await mutateFormalization();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer les pièces de formalisation.');
    } finally {
      setUploadingDocuments(false);
    }
  };

  const uploadFormalizationDocuments = async (files: File[]) => {
    if (!files.length) return;
    if (files.length + formalizationDocumentUrls.length > 5) {
      setError(language === 'en' ? 'A maximum of 5 formalization documents is allowed.' : 'Vous pouvez ajouter au maximum 5 pièces de formalisation.');
      return;
    }
    setUploadingDocuments(true);
    setError('');
    try {
      const result = await api.uploadFormalizationDocuments(files);
      await saveFormalizationDocuments([...formalizationDocumentUrls, ...result.documentUrls]);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Impossible de téléverser les pièces.');
      setUploadingDocuments(false);
    }
  };

  const handleSubmit = async () => {
    if (locating) return;
    if (coordinatesError) {
      setError(t('location_coordinates_error'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.createShop({
        type,
        name,
        description,
        city: city || undefined,
        district: district || undefined,
        neighborhood: neighborhood || undefined,
        market: market || undefined,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        category,
        mobileMoneyNumber: primaryMobileMoneyNumber,
        momoNumber: mobileMoneyProvider === 'orange_money' ? undefined : momoNumber || undefined,
        orangeMoneyNumber: mobileMoneyProvider === 'momo' ? undefined : orangeMoneyNumber || undefined,
        mobileMoneyProvider,
        deliveryMode: deliveryMethods[0] === 'home' ? 'home' : 'workshop',
        deliveryMethods,
        kycDocuments: formalizationDocumentUrls.map((url, index) => ({
          label: `formalization_document_${index + 1}`,
          url,
        })),
        isWomenLed,
        isCooperative,
      });
      if (user?.id && whatsappPhone.trim()) await api.updateProfile(user.id, { whatsappPhone: whatsappPhone.trim() });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La création de la boutique a échoué.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || !user) return <p className="text-stone-600">{t('action_loading')}</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-amber-700">{t('create_shop_badge')}</p>
        <h1 className="text-2xl font-semibold">{t('create_shop_title')}</h1>
        {/* Indicateur d'étapes */}
        <ol className="mt-4 flex gap-2 text-sm">
          {[t('create_shop_step1'), t('create_shop_step2'), t('create_shop_step3')].map((label, index) => (
            <li
              key={label}
              className={`flex-1 rounded-md border px-3 py-2 text-center ${step === index + 1
                  ? 'border-amber-700 bg-amber-50 font-medium text-amber-800'
                  : 'border-stone-200 text-stone-500'
                }`}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>
      </div>

      {step === 1 && (
        <section className="space-y-3">
          {SHOP_TYPES.map((shopType) => (
            <button
              key={shopType}
              type="button"
              onClick={() => setType(shopType)}
              className={`w-full rounded-lg border p-4 text-left transition ${type === shopType
                  ? 'border-amber-700 bg-amber-50'
                  : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
            >
              <p className="font-medium">{t(`create_shop_type_${shopType}`)}</p>
              <p className="mt-1 text-sm text-stone-600">{t(`create_shop_type_${shopType}_desc`)}</p>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full rounded-md bg-amber-700 py-2 font-medium text-white hover:bg-amber-800"
          >
            {t('create_shop_continue')}
          </button>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          <p className="text-xs text-stone-600"><span className="text-red-700" aria-hidden="true">*</span> {t('form_required')}</p>
          <div>
            <label htmlFor="whatsapp-phone" className="block text-sm font-medium">{t('create_shop_whatsapp')} <span className="font-normal text-stone-500">({t('create_shop_optional')})</span></label>
            <input id="whatsapp-phone" type="tel" value={whatsappPhone} onChange={(e) => setWhatsappPhone(e.target.value)} placeholder="6XX XXX XXX" className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600" />
            <p className="mt-1 text-xs text-stone-500">{t('create_shop_whatsapp_help')}</p>
          </div>
          <div>
            <p className="text-sm font-medium">{t('create_shop_payment_title')}</p>
            <p className="mt-1 text-xs text-stone-500">{t('create_shop_payment_help')}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([
                ['momo', 'MoMo'],
                ['orange_money', 'Orange Money'],
                ['both', t('create_shop_payment_both')],
              ] as const).map(([value, label]) => (
                <label key={value} className={`cursor-pointer rounded-md border px-2 py-2 text-center text-sm font-medium ${mobileMoneyProvider === value ? 'border-amber-700 bg-amber-50 text-amber-800' : 'border-stone-300 text-stone-600'}`}>
                  <input type="radio" name="mobile-money-provider" value={value} checked={mobileMoneyProvider === value} onChange={() => setMobileMoneyProvider(value)} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
          </div>
          {(mobileMoneyProvider === 'momo' || mobileMoneyProvider === 'both') ? <div>
            <label htmlFor="momo-phone" className="block text-sm font-medium">{t('create_shop_momo_number')}</label>
            <input id="momo-phone" type="tel" required placeholder="6XX XXX XXX" value={momoNumber} onChange={(e) => setMomoNumber(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600" />
          </div> : null}
          {(mobileMoneyProvider === 'orange_money' || mobileMoneyProvider === 'both') ? <div>
            <label htmlFor="orange-phone" className="block text-sm font-medium">{t('create_shop_orange_money_number')}</label>
            <input id="orange-phone" type="tel" required placeholder="6XX XXX XXX" value={orangeMoneyNumber} onChange={(e) => setOrangeMoneyNumber(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600" />
          </div> : null}
          <details className="rounded-md border border-stone-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-stone-700">{t('create_shop_add_documents')} <span className="font-normal text-stone-500">({t('create_shop_optional')})</span></summary>
            <p className="mt-2 text-xs text-stone-500">{t('create_shop_documents_help')}</p>
            <div className="mt-3 space-y-3">
              {formalizationDocumentUrls.map((url, index) => (
                <div key={url} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-stone-50 px-3 py-2">
                  <a href={url} target="_blank" rel="noreferrer" className="truncate text-sm text-amber-800 underline">
                    {language === 'en' ? 'Formalization document' : 'Pièce de formalisation'} {index + 1}
                  </a>
                  <button type="button" disabled={uploadingDocuments} onClick={() => void saveFormalizationDocuments(formalizationDocumentUrls.filter((_, itemIndex) => itemIndex !== index))} className="text-xs text-red-700 disabled:opacity-50">
                    {language === 'en' ? 'Remove' : 'Supprimer'}
                  </button>
                </div>
              ))}
              {!formalizationDocumentUrls.length ? <p className="text-xs text-stone-500">{language === 'en' ? 'No formalization document yet.' : 'Aucune pièce de formalisation pour le moment.'}</p> : null}
              {formalizationDocumentUrls.length < 5 ? (
                <label className="inline-block cursor-pointer rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
                  {uploadingDocuments ? (language === 'en' ? 'Uploading…' : 'Téléversement…') : (language === 'en' ? 'Add documents' : 'Ajouter des pièces')}
                  <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploadingDocuments} onChange={(event) => { void uploadFormalizationDocuments(Array.from(event.target.files ?? [])); event.target.value = ''; }} className="sr-only" />
                </label>
              ) : null}
              <p className="text-xs text-stone-500">{language === 'en' ? 'Optional. Up to 5 files. Documents are saved to your formalization profile and reused by the shop.' : 'Facultatif. Jusqu’à 5 fichiers. Les pièces sont enregistrées dans votre dossier de formalisation et réutilisées pour la boutique.'}</p>
            </div>
          </details>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm"
            >
              {t('action_back')}
            </button>
            <button
              type="button"
              disabled={!hasPaymentNumbers || uploadingDocuments}
              onClick={() => setStep(3)}
              className="flex-1 rounded-md bg-amber-700 py-2 font-medium text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {t('create_shop_continue')}
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          <p className="text-xs text-stone-600"><span className="text-red-700" aria-hidden="true">*</span> Champ obligatoire</p>
          <div>
            <label htmlFor="shop-name" className="block text-sm font-medium">
              {t('create_shop_name')} <span className="text-red-700" aria-hidden="true">*</span><span className="sr-only"> (obligatoire)</span>
            </label>
            <input
              id="shop-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600"
            />
          </div>
          <div className="space-y-3 rounded-md border border-stone-200 bg-stone-50 p-3">
            <p className="text-sm font-medium">{t('shop_location_choice')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <button type="button" onClick={useCurrentLocation} disabled={locating || submitting} aria-describedby="shop-location-current-help" className="w-full rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {t(locating ? 'shop_location_loading' : 'shop_location_current')}
                </button>
                <p id="shop-location-current-help" className="mt-2 text-xs text-stone-600">{t('shop_location_current_help')}</p>
              </div>
              <div>
                <button type="button" disabled={submitting} aria-describedby="shop-location-map-help" onClick={() => {
                  cancelLocationRequest();
                  setMapMode(true);
                  locationMap.current?.focus();
                  locationMap.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }} className="w-full rounded-md border border-amber-700 bg-white px-3 py-2 text-sm font-medium text-amber-800 disabled:opacity-50">
                  {t('shop_location_map')}
                </button>
                <p id="shop-location-map-help" className="mt-2 text-xs text-stone-600">{t('shop_location_map_help')}</p>
              </div>
            </div>
            <p className="text-xs text-stone-600">{t('shop_location_privacy')}</p>
            {locating && <p role="status" className="text-sm text-stone-600">{t('shop_location_loading')}</p>}
            {locationError && <p role="alert" className="text-sm text-red-700">{locationError}</p>}
            {locationAccuracy !== null && <p role="status" className="text-sm text-stone-700">{t('shop_location_accuracy')} {locationAccuracy.toLocaleString(language)} m. {t('shop_location_adjust')}</p>}
          </div>
          <GeographyFields value={{ city, district, neighborhood }} onChange={(value) => { setCity(value.city); setDistrict(value.district); setNeighborhood(value.neighborhood); }} language={language} requiredCity />
          <div>
            <div><label htmlFor="shop-market" className="block text-sm font-medium">{t('create_shop_market')}</label><input id="shop-market" value={market} onChange={(e) => setMarket(e.target.value)} placeholder={t('create_shop_landmark_placeholder')} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2" /></div>
            <p className="mt-1 text-xs text-stone-600">{t('shop_location_landmark_help')}</p>
          </div>
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-medium">{t('create_shop_position')}</legend>
            <p id="shop-gps-help" className="text-xs text-stone-600">{t('location_coordinates_help')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="shop-latitude" className="block text-sm font-medium">{t('location_latitude')}</label>
                <input id="shop-latitude" type="text" inputMode="decimal" value={latitudeInput} onChange={(event) => { cancelLocationRequest(); setLatitudeInput(event.target.value); }} placeholder="4.051100" aria-invalid={coordinatesError} aria-describedby={coordinatesError ? 'shop-gps-help shop-gps-error' : 'shop-gps-help'} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="shop-longitude" className="block text-sm font-medium">{t('location_longitude')}</label>
                <input id="shop-longitude" type="text" inputMode="decimal" value={longitudeInput} onChange={(event) => { cancelLocationRequest(); setLongitudeInput(event.target.value); }} placeholder="9.767900" aria-invalid={coordinatesError} aria-describedby={coordinatesError ? 'shop-gps-help shop-gps-error' : 'shop-gps-help'} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2" />
              </div>
            </div>
            {coordinatesError && <p id="shop-gps-error" role="alert" className="text-sm text-red-700">{t('location_coordinates_error')}</p>}
            <div ref={locationMap} tabIndex={-1} role="group" aria-label={t('create_shop_position')} className="rounded-md focus:outline-2 focus:outline-amber-700">
              {mapMode && <p role="status" className="mb-2 text-sm text-stone-700">{t('shop_location_map_help')}</p>}
              <LocationPicker latitude={validCoordinates ? latitude : null} longitude={validCoordinates ? longitude : null} onChange={([lat, lng]) => { cancelLocationRequest(); setLatitudeInput(lat.toFixed(6)); setLongitudeInput(lng.toFixed(6)); }} />
            </div>
          </fieldset>
          <div>
            <label htmlFor="shop-description" className="block text-sm font-medium">
              {t('create_shop_desc')} <span className="text-red-700" aria-hidden>*</span>
            </label>
            <textarea
              id="shop-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-describedby="shop-description-help"
              placeholder="Présentez votre activité, vos produits ou vos services."
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600"
            />
            <p id="shop-description-help" className="mt-1 text-xs text-stone-600">Champ obligatoire : cette description aide les clients à comprendre votre activité.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="shop-category" className="block text-sm font-medium">
                {t('create_shop_category')}
              </label>
              <select
                id="shop-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 outline-none focus:border-amber-600"
              >
                {categoryGroups(PRODUCT_CATEGORIES).map((group) => (
                  <optgroup key={group.key} label={language === 'en' ? group.labelEn : group.labelFr}>
                    {group.categories.map((c) => (
                      <option key={c.value} value={c.value}>{categoryLabel(c.value, language)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="shop-delivery" className="block text-sm font-medium">
                {t('create_shop_delivery')}
              </label>
              <div className="mt-1 grid gap-2 sm:grid-cols-3">
                {([
                  ['workshop', t('create_shop_workshop')],
                  ['home', t('create_shop_home')],
                  ['carrier', 'Transporteur'],
                ] as const).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2 rounded-md border border-stone-200 p-2 text-sm">
                    <input type="checkbox" checked={deliveryMethods.includes(value)} onChange={() => setDeliveryMethods((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} />
                    {label}
                  </label>
                ))}
              </div>
              {!deliveryMethods.length ? <p className="mt-1 text-xs text-red-700">Sélectionnez au moins un mode.</p> : null}
            </div>
          </div>
          <div className="space-y-3">
            <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isWomenLed}
                  onChange={(e) => setIsWomenLed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                />
                <div>
                  <span className="text-sm font-semibold text-rose-950">🌸 Entrepreneuriat Féminin (BuyFromWomen)</span>
                  <p className="text-xs text-rose-800">Structure dirigée par une femme artisane. Badge « Créatrice locale » attribué à vos annonces.</p>
                </div>
              </label>
            </div>

            <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCooperative}
                  onChange={(e) => setIsCooperative(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <span className="text-sm font-semibold text-indigo-950">🤝 Coopérative / Groupement d’Artisans (GIC)</span>
                  <p className="text-xs text-indigo-800">Structure collective regroupant plusieurs artisans. Badge « Coopérative / GIC » attribué.</p>
                </div>
              </label>
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {(!name || !description) && <p className="text-sm text-amber-800">Renseignez le nom et la description de votre boutique pour continuer.</p>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm"
            >
              Retour
            </button>
            <button
              type="button"
              disabled={!name || !description || submitting || locating || coordinatesError}
              onClick={handleSubmit}
              className="flex-1 rounded-md bg-amber-700 py-2 font-medium text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {submitting ? 'Création…' : 'Créer la boutique'}
            </button>
          </div>
          <p className="text-xs text-stone-500">
            {type === 'artisan'
              ? "Boutique Artisan : votre demande passera en « En attente de validation ». Les pièces KYC pourront être complétées ensuite."
              : 'La boutique sera active immédiatement si les preuves sont complètes, sinon elle restera en attente de validation.'}
          </p>
        </section>
      )}
    </div>
  );
}
