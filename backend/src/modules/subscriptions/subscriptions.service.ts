import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, IsNull, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { AiImageGeneration, PromotionCode, PromotionRedemption, Subscription, SubscriptionPlan, User } from '../../entities/index.js';
import { MomoService } from '../momo/momo.service.js';
import { NotchPayService } from '../payments/notchpay.service.js';
import { isDemoMode } from '../../demo-mode.js';

/** Limites de l'offre gratuite, à ajuster après le pilote. */
export const FREE_PLAN_LISTING_LIMIT = 3;

export type SponsoringPolicy = {
  maxSponsored: number;
  durationDays: number;
};

export const SPONSORING_POLICIES: Record<string, SponsoringPolicy> = {
  'visibilite-7': { maxSponsored: 1, durationDays: 7 },
  'local-plus': { maxSponsored: 2, durationDays: 7 },
  'croissance': { maxSponsored: 3, durationDays: 15 },
  'premium-growth': { maxSponsored: 5, durationDays: 30 },
};

export const AI_IMAGE_QUOTAS: Record<string, number> = {
  'visibilite-7': 2,
  'local-plus': 10,
  croissance: 20,
  'premium-growth': 50,
};

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(Subscription)
    private subscriptionRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionPlan)
    private planRepository: Repository<SubscriptionPlan>,
    private dataSource: DataSource,
    private momoService: MomoService,
    @Optional()
    @InjectRepository(PromotionCode)
    private promotionRepository?: Repository<PromotionCode>,
    @Optional()
    @InjectRepository(AiImageGeneration)
    private aiImageGenerationRepository?: Repository<AiImageGeneration>,
    @Optional()
    private notchPayService?: NotchPayService,
  ) {}

  private readonly defaultPlans: Array<{
    slug: string;
    name: string;
    price: number;
    currency: string;
    durationDays: number;
    description: string;
    features: string[];
    sortOrder: number;
  }> = [
    {
      slug: 'starter',
      name: 'Gratuit',
      price: 0,
      currency: 'XAF',
      durationDays: 30,
      description: 'Recevez des demandes de devis et démarrez votre activité sans frais.',
      features: ['Profil artisan', '3 annonces actives', 'Réception de demandes de devis', 'Messagerie et WhatsApp'],
      sortOrder: 1,
    },
    {
      slug: 'local-plus',
      name: 'Pro',
      price: 3000,
      currency: 'XAF',
      durationDays: 30,
      description: 'Pour développer votre présence et mettre vos offres en avant.',
      features: ['Tout le plan Gratuit', 'Annonces illimitées', '2 annonces mises en avant pendant 7 jours', 'Priorité locale'],
      sortOrder: 2,
    },
    {
      slug: 'premium-growth',
      name: 'Premium',
      price: 10000,
      currency: 'XAF',
      durationDays: 30,
      description: 'Pour renforcer votre visibilité et développer votre activité.',
      features: ['Tout le plan Pro', '5 annonces mises en avant pendant 30 jours'],
      sortOrder: 3,
    },
    {
      slug: 'visibilite-7',
      name: 'Boost',
      price: 1000,
      currency: 'XAF',
      durationDays: 7,
      description: 'Une mise en avant ponctuelle pendant 7 jours.',
      features: ['Tout le plan Gratuit', '1 annonce mise en avant pendant 7 jours'],
      sortOrder: 4,
    },
  ];

  async getPlans(): Promise<SubscriptionPlan[]> {
    return this.syncDefaultPlans();
  }

  async createDefaultPlans(): Promise<SubscriptionPlan[]> {
    return this.syncDefaultPlans();
  }

  private async syncDefaultPlans(): Promise<SubscriptionPlan[]> {
    const allPlans = await this.planRepository.find();
    const bySlug = new Map(allPlans.filter((plan) => !!plan.slug).map((plan) => [plan.slug, plan]));
    const legacyNames = new Map(
      allPlans
        .filter((plan) => ['Starter', 'Pro', 'Premium', 'Premium Artisan'].includes(plan.name))
        .map((plan) => [plan.name, plan]),
    );

    const savedPlans: SubscriptionPlan[] = [];

    for (const planData of this.getConfiguredPlans()) {
      const existing = bySlug.get(planData.slug) ?? legacyNames.get(planData.name) ?? (await this.planRepository.findOne({ where: { name: planData.name } }));

      if (existing) {
        const updated = {
          ...existing,
          ...planData,
          isActive: true,
        };

        const saved = await this.planRepository.save(updated);
        bySlug.set(saved.slug, saved);
        legacyNames.set(saved.name, saved);
        savedPlans.push(saved);
        continue;
      }

      const created = await this.planRepository.save(this.planRepository.create({ ...planData, isActive: true }));
      bySlug.set(created.slug, created);
      legacyNames.set(created.name, created);
      savedPlans.push(created);
    }

    const retiredGrowthPlan = bySlug.get('croissance');
    if (retiredGrowthPlan?.isActive) {
      await this.planRepository.save({ ...retiredGrowthPlan, isActive: false });
    }

    return savedPlans.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }

  private getConfiguredPlans() {
    if (process.env.MOMO_MODE !== 'sandbox') return this.defaultPlans;

    return this.defaultPlans;
  }

  async createDefaultPlan(): Promise<SubscriptionPlan> {
    const plans = await this.syncDefaultPlans();
    return plans.find((plan) => plan.slug === 'premium-growth') ?? plans[0];
  }

  getCapabilities() {
    return { promotionPilotEnabled: process.env.SUBSCRIPTION_PROMO_PILOT_ENABLED === 'true' };
  }

  async activateWithPromotion(userId: string, planId: string, promotionCode: unknown) {
    if (!this.getCapabilities().promotionPilotEnabled) {
      throw new ForbiddenException('L’activation par code promotionnel est désactivée.');
    }
    if (typeof promotionCode !== 'string' || !/^[A-Za-z0-9_-]{3,40}$/.test(promotionCode.trim())) {
      throw new BadRequestException('Un code promotionnel valide est requis.');
    }
    return this.createSubscription(userId, planId, undefined, promotionCode.trim(), 'promotion_pilot');
  }

  async createSubscription(
    userId: string,
    planId: string,
    payerPhone?: string,
    promotionCode?: string,
    provider: 'notchpay' | 'promotion_pilot' = 'notchpay',
    paymentMethod: 'momo' | 'orange_money' | 'card' = 'momo',
  ): Promise<Subscription & { redirectUrl?: string | null; discountPercent?: number; originalAmount?: number }> {
    return this.dataSource.transaction(async (manager) => {
      const plan = await manager.findOne(SubscriptionPlan, { where: { id: planId } });
      if (!plan || !plan.isActive) throw new NotFoundException('Plan introuvable ou inactif');
      const user = await manager.findOne(User, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('Utilisateur introuvable');
      const activeSubscription = await manager.findOne(Subscription, { where: { userId, status: 'active' } });
      if (activeSubscription && (!activeSubscription.endDate || activeSubscription.endDate.getTime() > Date.now())) {
        throw new BadRequestException('Vous avez déjà un abonnement actif. Attendez son expiration avant de souscrire à un nouveau plan.');
      }
      const promo = promotionCode ? await manager.findOne(PromotionCode, { where: { code: promotionCode.trim().toUpperCase(), active: true }, lock: { mode: 'pessimistic_write' } }) : null;
      if (promotionCode && !promo) throw new BadRequestException('Code promotionnel invalide ou désactivé');
      if (promo?.expiresAt && promo.expiresAt.getTime() <= Date.now()) throw new BadRequestException('Ce code promotionnel a expiré');
      if (promo?.allowedPlanSlugs?.length && !promo.allowedPlanSlugs.includes(plan.slug)) {
        throw new BadRequestException('Ce code promotionnel ne s’applique pas à ce plan.');
      }
      if (promo?.maxUses !== null && promo && promo.usedCount >= promo.maxUses) throw new BadRequestException('Ce code promotionnel a atteint sa limite d’utilisation.');
      if (promo) {
        const previousRedemption = await manager.findOne(PromotionRedemption, { where: { promotionCodeId: promo.id, userId } });
        if (previousRedemption) throw new BadRequestException('Ce code promotionnel a déjà été utilisé sur votre compte.');
      }
      const originalAmount = Number(plan.price);
      const discountPercent = promo?.discountPercent ?? 0;
      const amount = Math.max(0, Math.round(originalAmount * (100 - discountPercent) / 100));

      const subscription = await manager.save(
        manager.create(Subscription, {
          userId,
          planId: plan.id,
          isDemo: isDemoMode(),
          status: 'pending',
          amount,
          currency: plan.currency,
          startDate: new Date(),
          endDate: new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000),
          nextPaymentAt: new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000),
          provider,
        }),
      );

      if (provider === 'promotion_pilot') {
        if (!promo) throw new BadRequestException('Un code promotionnel est requis.');
        await manager.save(manager.create(PromotionRedemption, { promotionCodeId: promo.id, userId }));
        promo.usedCount += 1;
        await manager.save(promo);
        subscription.status = 'active';
        subscription.paymentStatus = amount > 0 ? 'pending' : 'not_required';
        subscription.lastPaymentAt = null;
        subscription.nextPaymentAt = null;
        const saved = await manager.save(subscription);
        return Object.assign(saved, { redirectUrl: null, discountPercent, originalAmount });
      }

      if (amount === 0) {
        if (promo) {
          await manager.save(manager.create(PromotionRedemption, { promotionCodeId: promo.id, userId }));
          promo.usedCount += 1;
          await manager.save(promo);
        }
        subscription.status = 'active';
        subscription.lastPaymentAt = new Date();
        const savedFreeSubscription = await manager.save(subscription);
        return Object.assign(savedFreeSubscription, { redirectUrl: null, discountPercent, originalAmount });
      }

      const normalizedPhone = paymentMethod === 'card'
        ? undefined
        : this.normalizeMomoPhone(payerPhone);
      const reference = `SUB-${subscription.id}-${randomBytes(8).toString('hex')}`;

      let result: {
        status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED';
        reference?: string;
        transactionId?: string;
        authorizationUrl?: string;
        referenceId?: string;
        redirectUrl?: string;
      };
      if (this.notchPayService) {
        result = await this.notchPayService.initializePayment({
            amount,
            reference,
            method: paymentMethod,
            customer: paymentMethod === 'card'
              ? { name: user.name, email: user.email }
              : { phone: normalizedPhone },
            description: `Abonnement ArtisanConnect ${plan.name}`,
          });
      } else {
        if (paymentMethod === 'card') {
          throw new BadRequestException('Le paiement carte nécessite Notch Pay.');
        }
        result = await this.momoService.initiateCollectionPayment({
            orderId: `SUB-${subscription.id}`,
            amount,
            currency: 'XAF',
            externalId: `SUB-${subscription.id}`,
            payerPhone: normalizedPhone ?? this.normalizeMomoPhone(payerPhone),
            callbackUrl: this.momoService.getWebhookUrl('subscriptions/webhook'),
            payerMessage: 'Abonnement ArtisanConnect',
            payeeNote: `Abonnement ${plan.name}`,
          });
      }

      subscription.paymentReference = this.notchPayService
        ? result.reference || reference
        : result.referenceId || `SUB-${subscription.id}`;
      subscription.paymentTransactionId = this.notchPayService
        ? result.transactionId || null
        : null;
      subscription.paymentStatus = 'pending';
      if (result.status === 'SUCCESS') {
        subscription.status = 'active';
        subscription.lastPaymentAt = new Date();
        subscription.paymentStatus = null;
        if (promo) {
          await manager.save(manager.create(PromotionRedemption, { promotionCodeId: promo.id, userId }));
          promo.usedCount += 1;
          await manager.save(promo);
        }
      } else if (result.status === 'FAILED') {
        subscription.status = 'failed';
      }

      const savedSubscription = await manager.save(subscription);
      return Object.assign(savedSubscription, {
        redirectUrl: this.notchPayService
          ? result.authorizationUrl || null
          : result.redirectUrl || null,
        discountPercent,
        originalAmount,
      });
    });
  }

  async renewSubscription(subscriptionId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepository.findOne({ where: { id: subscriptionId }, relations: { plan: true } });
    if (!subscription) throw new NotFoundException('Abonnement introuvable');
    if (subscription.provider === 'promotion_pilot') {
      throw new BadRequestException('Cet abonnement pilote ne peut pas être renouvelé automatiquement par MoMo.');
    }

    const result = await this.momoService.initiateCollectionPayment({
      orderId: `RENEW-${subscription.id}`,
      amount: Number(subscription.amount),
      currency: 'XAF',
      externalId: `RENEW-${subscription.id}`,
      payerPhone: '000000000',
      callbackUrl: this.momoService.getWebhookUrl('subscriptions/webhook'),
      payerMessage: 'Renouvellement abonnement ArtisanConnect',
      payeeNote: `Renouvellement ${subscription.plan?.name || 'abonnement'}`,
    });

    if (result.status === 'SUCCESS') {
      subscription.status = 'active';
      subscription.lastPaymentAt = new Date();
      subscription.nextPaymentAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      subscription.paymentReference = result.referenceId || subscription.paymentReference;
      return this.subscriptionRepository.save(subscription);
    }

    subscription.status = 'failed';
    return this.subscriptionRepository.save(subscription);
  }

  async findByUser(userId: string): Promise<Subscription[]> {
    return this.subscriptionRepository.find({ where: { userId }, relations: { plan: true } });
  }

  async listPromotionCodes() {
    return this.promotionRepository?.find({ order: { createdAt: 'DESC' } }) ?? [];
  }

  async createPromotionCode(data: { code: string; discountPercent: number; expiresAt?: string | null; maxUses?: number | null; allowedPlanSlugs?: string[] | null }) {
    const code = data.code.trim().toUpperCase();
    const discountPercent = Number(data.discountPercent);
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new BadRequestException('Le code doit contenir 3 à 40 caractères : lettres, chiffres, tiret ou underscore.');
    if (!Number.isInteger(discountPercent) || discountPercent < 10 || discountPercent > 100) throw new BadRequestException('La remise doit être comprise entre 10 % et 100 %.');
    const maxUses = data.maxUses === null || data.maxUses === undefined || data.maxUses === 0 ? null : Number(data.maxUses);
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) throw new BadRequestException('La limite d’utilisation doit être un entier positif.');
    const allowedPlanSlugs = data.allowedPlanSlugs?.filter(Boolean) ?? null;
    if (!this.promotionRepository) throw new BadRequestException('Les codes promotionnels ne sont pas configurés.');
    const existing = await this.promotionRepository.findOne({ where: { code } });
    if (existing) throw new BadRequestException('Ce code promotionnel existe déjà.');
    return this.promotionRepository.save(this.promotionRepository.create({ code, discountPercent, expiresAt: data.expiresAt ? new Date(data.expiresAt) : null, maxUses, allowedPlanSlugs: allowedPlanSlugs?.length ? allowedPlanSlugs : null }));
  }

  async setPromotionCodeActive(id: string, active: boolean) {
    if (!this.promotionRepository) throw new BadRequestException('Les codes promotionnels ne sont pas configurés.');
    const promo = await this.promotionRepository.findOne({ where: { id } });
    if (!promo) throw new NotFoundException('Code promotionnel introuvable');
    promo.active = active;
    return this.promotionRepository.save(promo);
  }

  /** Un abonnement compte comme Premium tant qu'il est actif et non expiré. */
  async isPremium(userId: string): Promise<boolean> {
    const plan = await this.getActivePlan(userId);
    return Boolean(plan && SPONSORING_POLICIES[plan.slug]);
  }

  async hasActivePlan(userId: string, slug: string): Promise<boolean> {
    const plan = await this.getActivePlan(userId);
    return plan?.slug === slug;
  }

  async getAiImageQuota(userId: string) {
    const subscription = await this.subscriptionRepository.findOne({
      where: { userId, status: 'active' },
      relations: { plan: true },
      order: { createdAt: 'DESC' },
    });
    const planSlug = subscription?.plan?.slug ?? null;
    const limit = planSlug ? AI_IMAGE_QUOTAS[planSlug] ?? 0 : 0;
    const used = subscription && this.aiImageGenerationRepository
      ? await this.aiImageGenerationRepository.count({ where: { userId, subscriptionId: subscription.id } })
      : 0;
    return { planSlug, limit, used, remaining: Math.max(0, limit - used), subscriptionId: subscription?.id ?? null };
  }

  async getSponsoringPolicy(userId: string): Promise<SponsoringPolicy | null> {
    const plan = await this.getActivePlan(userId);
    return plan ? SPONSORING_POLICIES[plan.slug] ?? null : null;
  }

  private async getActivePlan(userId: string): Promise<SubscriptionPlan | null> {
    const now = new Date();
    const subscriptions = await this.subscriptionRepository.find({
      where: [
        { userId, status: 'active', endDate: MoreThan(now) },
        { userId, status: 'active', endDate: IsNull() },
      ],
      relations: { plan: true },
      order: { createdAt: 'DESC' },
    });

    return subscriptions.find((subscription) => Boolean(subscription.plan))?.plan ?? null;
  }

  async findPremiumUserIds(userIds: string[]): Promise<Set<string>> {
    if (!userIds.length) return new Set();
    const subscriptions = await this.subscriptionRepository.find({
      where: { userId: In(userIds), status: 'active' },
      relations: { plan: true },
    });
    const now = new Date();
    return new Set(
      subscriptions
        .filter((subscription) => (!subscription.endDate || new Date(subscription.endDate) > now) && Boolean(subscription.plan && SPONSORING_POLICIES[subscription.plan.slug]))
        .map((subscription) => subscription.userId),
    );
  }

  /** État du plan affiché à l'artisan : offre courante, échéance et quota d'annonces. */
  async planStatus(userId: string) {
    const now = new Date();
    const subscriptions = await this.subscriptionRepository.find({
      where: { userId },
      relations: { plan: true },
      order: { createdAt: 'DESC' },
    });
    const current = subscriptions.find(
      (subscription) => subscription.status === 'active' && (!subscription.endDate || new Date(subscription.endDate) > now),
    );
    const latestWithPlan = subscriptions.find((subscription) => Boolean(subscription.plan));
    const isPaidPlan = Boolean(current?.plan?.slug && SPONSORING_POLICIES[current.plan.slug]);

    return {
      premium: isPaidPlan,
      planName: current?.plan?.name ?? latestWithPlan?.plan?.name ?? 'Offre gratuite',
      planSlug: current?.plan?.slug ?? latestWithPlan?.plan?.slug ?? null,
      endDate: current?.endDate ?? latestWithPlan?.endDate ?? null,
      listingLimit: isPaidPlan ? null : FREE_PLAN_LISTING_LIMIT,
      paymentStatus: current?.paymentStatus ?? null,
      amountDue: current?.paymentStatus === 'pending' ? Number(current.amount) : 0,
    };
  }

  private normalizeMomoPhone(phone?: string): string {
    const normalized = String(phone || '').replace(/[\s().-]/g, '');
    if (!/^\+?\d{8,15}$/.test(normalized)) {
      throw new BadRequestException('Numéro MoMo invalide');
    }
    return normalized;
  }

  async confirmMomoPayment(userId: string, referenceId: string): Promise<Subscription> {
    const subscriptionId = referenceId.startsWith('SUB-') ? referenceId.replace('SUB-', '') : referenceId;
    const isSubscriptionId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subscriptionId);
    const subscription = await this.subscriptionRepository.findOne({
      where: isSubscriptionId
        ? [
            { userId, paymentReference: referenceId },
            { userId, id: subscriptionId },
          ]
        : { userId, paymentReference: referenceId },
      relations: { plan: true },
    });
    if (!subscription) throw new NotFoundException('Abonnement introuvable pour cette référence MoMo');
    if (subscription.provider === 'promotion_pilot') {
      throw new BadRequestException('Cet abonnement pilote ne correspond pas à un paiement MoMo.');
    }

    const result = this.notchPayService && subscription.paymentTransactionId
      ? await this.notchPayService.getPaymentStatus(
          subscription.paymentTransactionId,
          subscription.paymentReference || `SUB-${subscription.id}`,
        )
      : await this.momoService.getPaymentStatus(subscription.paymentReference || `SUB-${subscription.id}`);
    if (result.status === 'SUCCESS') {
      subscription.status = 'active';
      subscription.lastPaymentAt = new Date();
      subscription.paymentStatus = null;
      const durationDays = subscription.plan?.durationDays || 30;
      subscription.endDate = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
      subscription.nextPaymentAt = subscription.endDate;
      return this.subscriptionRepository.save(subscription);
    }

    if (result.status === 'FAILED' || result.status === 'EXPIRED') {
      subscription.status = 'failed';
      return this.subscriptionRepository.save(subscription);
    }

    return subscription;
  }

  async handleNotchPayWebhook(body: Record<string, unknown>): Promise<{ success: boolean; message: string }> {
    const eventType = String(body.type || '').trim();
    if (!['payment.complete', 'payment.failed', 'payment.canceled', 'payment.expired'].includes(eventType)) {
      throw new BadRequestException('Événement webhook Notch Pay non pris en charge');
    }
    const data = body.data && typeof body.data === 'object'
      ? body.data as Record<string, unknown>
      : {};
    const reference = String(data.merchant_reference || data.trxref || data.reference || '').trim();
    if (!reference) throw new BadRequestException('Référence Notch Pay absente');
    const subscription = await this.subscriptionRepository.findOne({ where: { paymentReference: reference } });
    if (!subscription) return { success: false, message: 'Abonnement introuvable pour cette référence Notch Pay' };
    if (subscription.provider === 'promotion_pilot') {
      throw new BadRequestException('Un webhook Notch Pay ne peut pas modifier un abonnement pilote.');
    }
    if (!this.notchPayService || !subscription.paymentTransactionId) {
      throw new BadRequestException('Transaction Notch Pay introuvable');
    }
    const result = await this.notchPayService.getPaymentStatus(
      subscription.paymentTransactionId,
      reference,
    );
    if (result.status === 'SUCCESS') {
      subscription.status = 'active';
      subscription.lastPaymentAt = new Date();
      subscription.paymentStatus = null;
      subscription.nextPaymentAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await this.subscriptionRepository.save(subscription);
      return { success: true, message: 'Abonnement activé' };
    }
    if (result.status === 'FAILED') {
      subscription.status = 'failed';
      await this.subscriptionRepository.save(subscription);
      return { success: true, message: 'Abonnement rejeté' };
    }
    return { success: true, message: 'Webhook abonnement reçu' };
  }

  async handleMomoWebhook(body: Record<string, unknown>): Promise<{ success: boolean; message: string }> {
    const payload = this.momoService.handleWebhook(body);
    const externalId = String(payload.externalId || payload.referenceId || '').trim();
    const status = payload.status;

    if (!externalId) {
      return { success: false, message: 'Référence MoMo absente' };
    }

    const subscriptionKey = externalId.startsWith('SUB-') ? externalId.replace('SUB-', '') : externalId;
    const subscription = await this.subscriptionRepository.findOne({ where: { id: subscriptionKey } });
    if (!subscription) {
      return { success: false, message: `Abonnement introuvable ${subscriptionKey}` };
    }
    if (subscription.provider === 'promotion_pilot') {
      throw new BadRequestException('Un webhook MoMo ne peut pas modifier un abonnement pilote.');
    }

    if (status === 'SUCCESS') {
      subscription.status = 'active';
      subscription.lastPaymentAt = new Date();
      subscription.nextPaymentAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await this.subscriptionRepository.save(subscription);
      return { success: true, message: 'Abonnement activé' };
    }

    if (status === 'FAILED' || status === 'EXPIRED') {
      subscription.status = 'failed';
      await this.subscriptionRepository.save(subscription);
      return { success: true, message: 'Abonnement rejeté' };
    }

    return { success: true, message: 'Webhook abonnement reçu' };
  }
}
