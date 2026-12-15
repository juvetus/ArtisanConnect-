'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { MOBILE_MONEY_ENABLED, MOBILE_MONEY_TEST_MODE } from '@/lib/pilot-capabilities';
import { trackEvent } from '@/lib/analytics';

export default function PaymentPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-stone-600">Chargement...</div>}>
      <PaymentPageContent />
    </Suspense>
  );
}

function PaymentPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const type = searchParams.get('type') || 'subscription';
  const requestedPlan = searchParams.get('plan');
  const { user, ready } = useAuth();
  const [plans, setPlans] = useState<Array<{ id: string; name: string; price: number; currency: string; durationDays: number; description?: string | null }>>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [payerPhone, setPayerPhone] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'momo' | 'orange_money' | 'card'>('momo');
  const currentPayerPhone = payerPhone ?? user?.phone ?? '';
  const [promotionCode, setPromotionCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [promotionPilotEnabled, setPromotionPilotEnabled] = useState(false);
  const [activatedWithPromotion, setActivatedWithPromotion] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.push('/login');
      return;
    }

    Promise.all([api.getSubscriptionPlans(), api.getSubscriptionCapabilities()]).then(([data, capabilities]) => {
      setPromotionPilotEnabled(capabilities.promotionPilotEnabled);
      setPlans(data);
      const requested = data.find((plan) => plan.id === requestedPlan || plan.name.toLowerCase().replace(/\s+/g, '-') === requestedPlan);
      if (requested) {
        setSelectedPlanId(requested.id);
      } else if (data[0]) {
        setSelectedPlanId(data[0].id);
      }
    }).catch(() => setError('Impossible de charger les plans d’abonnement.'));

  }, [ready, requestedPlan, router, user]);

  const handleActivatePromotion = async () => {
    if (!selectedPlanId || !promotionCode.trim()) {
      setError('Choisissez un plan et saisissez un code promotionnel.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await api.activateSubscriptionWithPromotion(selectedPlanId, promotionCode.trim());
      setActivatedWithPromotion(true);
      setSuccess(true);
      setMessage(result.paymentStatus === 'pending'
        ? `Votre abonnement est actif avec une remise de ${result.discountPercent} %. Paiement en attente : ${Number(result.amount).toLocaleString('fr-FR')} FCFA, à régler en espèces auprès de l’équipe ArtisanConnect. Aucun paiement mobile n’a été effectué.`
        : 'Votre abonnement est actif. Aucun montant à payer après application du code promotionnel.');
      trackEvent('subscription_created', { targetId: selectedPlanId, label: 'promotion_pilot' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'L’activation du code promotionnel a échoué.');
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async () => {
    if (!MOBILE_MONEY_ENABLED) return;
    if (!selectedPlanId) {
      setError('Veuillez choisir un plan.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const result = await api.createSubscription(selectedPlanId, currentPayerPhone, paymentMethod, promotionCode.trim() || undefined);
      trackEvent('subscription_created', { targetId: selectedPlanId, label: plans.find((plan) => plan.id === selectedPlanId)?.name });
      if (result.redirectUrl) {
        window.location.assign(result.redirectUrl);
        return;
      }

      setSuccess(true);
      setMessage(MOBILE_MONEY_TEST_MODE
        ? 'Parcours Mobile Money de test terminé. Aucune somme réelle n’a été encaissée.'
        : result.status === 'active'
          ? `Votre abonnement est actif${result.discountPercent ? ` avec une remise de ${result.discountPercent} %` : ''}.`
        : `Paiement initié${result.discountPercent ? ` avec une remise de ${result.discountPercent} %` : ''}. Référence : ${result.paymentReference || 'en attente de confirmation MoMo'}.`);
      if (result.paymentReference) {
        router.push(`/payment/callback?type=subscription&referenceId=${encodeURIComponent(result.paymentReference)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Le paiement MoMo a échoué.');
    } finally {
      setLoading(false);
    }
  };

  if (!ready || !user) {
    return <div className="p-8 text-center text-stone-600">Chargement...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">Paiement</p>
          <h1 className="mt-2 text-3xl font-semibold text-stone-900">
            {type === 'subscription' ? 'Abonnement ArtisanConnect' : 'Payer avec MoMo'}
          </h1>
        </div>
        <Link href="/dashboard" className="text-sm font-medium text-amber-700 underline">Retour au dashboard</Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-stone-900">Choisir un plan</h2>
          <div className="mt-4 space-y-3">
            {plans.length === 0 ? (
              <p className="text-sm text-stone-500">Aucun plan disponible pour le moment.</p>
            ) : (
              plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  disabled={loading || success}
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selectedPlanId === plan.id ? 'border-amber-600 bg-amber-50' : 'border-stone-200 bg-stone-50 hover:border-stone-300'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-stone-900">{plan.name}</p>
                      <p className="mt-1 text-sm text-stone-600">{plan.description || 'Abonnement mensuel'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-stone-900">{Number(plan.price).toLocaleString('fr-FR')} FCFA</p>
                      <p className="text-xs text-stone-500">/{plan.durationDays} jours</p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-amber-700 uppercase tracking-[0.18em]">{promotionPilotEnabled ? 'Phase pilote' : MOBILE_MONEY_TEST_MODE ? 'Mode test' : 'Paiement'}</p>
          <h3 className="mt-3 text-2xl font-semibold text-stone-900">{promotionPilotEnabled ? 'Activer avec un code promotionnel' : 'Payer avec Notch Pay'}</h3>
          {promotionPilotEnabled && <p className="mt-2 text-sm text-stone-700">Un code valide active immédiatement le plan. Le montant restant après remise est enregistré comme paiement en attente, à régler en espèces auprès de l’équipe ArtisanConnect.</p>}
          <p role="note" className={`mt-2 rounded-md border p-3 text-sm ${MOBILE_MONEY_ENABLED ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-stone-200 bg-stone-100 text-stone-600'}`}>
            {!MOBILE_MONEY_ENABLED ? 'Paiement mobile bientôt disponible.' : MOBILE_MONEY_TEST_MODE ? 'Sandbox/mock : aucune somme réelle ne sera encaissée. N’effectuez pas de transfert réel à la suite de ce test.' : 'Suivez les instructions de paiement et vérifiez la confirmation avant de considérer la transaction comme réglée.'}
          </p>

          <fieldset className="mt-5">
            <legend className="block text-sm font-medium text-stone-800">Moyen de paiement</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {([
                ['momo', 'MTN MoMo'],
                ['orange_money', 'Orange Money'],
                ['card', 'Carte bancaire'],
              ] as const).map(([value, label]) => (
                <label key={value} className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${paymentMethod === value ? 'border-amber-600 bg-amber-50 font-medium text-amber-950' : 'border-stone-200 bg-white text-stone-700'}`}>
                  <input type="radio" name="subscription-payment-method" value={value} checked={paymentMethod === value} onChange={() => setPaymentMethod(value)} className="mr-2" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {paymentMethod === 'card' ? (
            <p role="note" className="mt-5 rounded-md border border-amber-200 bg-white p-3 text-sm text-amber-950">
              Les coordonnées de carte sont saisies uniquement sur la page sécurisée Notch Pay. ArtisanConnect ne les conserve pas.
            </p>
          ) : (
            <>
              <label htmlFor="payerPhone" className="mt-5 block text-sm font-medium text-stone-800">
                {paymentMethod === 'momo' ? 'Numéro MTN MoMo' : 'Numéro Orange Money'}
              </label>
              <input
                id="payerPhone"
                type="tel"
                value={currentPayerPhone}
                onChange={(event) => setPayerPhone(event.target.value)}
                disabled={!MOBILE_MONEY_ENABLED}
                placeholder={paymentMethod === 'momo' ? 'Ex: 237670000000' : 'Ex: 237690000000'}
                className="mt-2 w-full rounded-md border border-stone-200 px-3 py-2 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
              />
            </>
          )}

          <label htmlFor="promotionCode" className="mt-5 block text-sm font-medium text-stone-800">
            {promotionPilotEnabled ? 'Code promotionnel' : 'Code promotionnel (facultatif)'}
          </label>
          <input
            id="promotionCode"
            type="text"
            value={promotionCode}
            disabled={loading || success}
            onChange={(event) => setPromotionCode(event.target.value.toUpperCase())}
            placeholder="Ex: PILOTE2026"
            className="mt-2 w-full rounded-md border border-stone-200 px-3 py-2 text-sm uppercase outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <p className="mt-1 text-xs text-stone-500">{promotionPilotEnabled ? 'Un code créé par l’administrateur est requis pour l’activation pilote.' : 'Laissez vide si vous ne disposez pas d’un code.'}</p>
          {promotionPilotEnabled && <button type="button" disabled={loading || success || !selectedPlanId || !promotionCode.trim()} onClick={handleActivatePromotion} className="mt-4 w-full rounded-md bg-amber-700 px-4 py-3 text-sm font-medium text-white disabled:opacity-50">{loading ? 'Activation…' : 'Activer mon abonnement avec ce code'}</button>}

          {error && <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {message && <p className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}

          <button
            type="button"
            onClick={() => void handlePay()}
            disabled={!MOBILE_MONEY_ENABLED || loading || success || !selectedPlanId}
            className="mt-6 w-full rounded-md bg-amber-700 px-4 py-3 text-sm font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:bg-stone-400 disabled:text-stone-100 transition"
          >
            {!MOBILE_MONEY_ENABLED ? 'Bientôt disponible' : loading ? 'Traitement...' : 'Payer avec Notch Pay'}
          </button>

          {success && (
            <div className="mt-5 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
              {activatedWithPromotion ? <Link href="/dashboard" className="font-medium text-amber-800 underline">Voir mon abonnement actif</Link>
                : MOBILE_MONEY_TEST_MODE ? 'Parcours de test terminé; aucun paiement réel n’a été encaissé.' : 'Paiement lancé. Vérifiez son statut avant de considérer votre abonnement comme réglé.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
