import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, LessThanOrEqual, Repository } from 'typeorm';
import { isDemoMode } from '../../demo-mode.js';
import { CustomerRequest, Listing, Service, ServiceReview, Shop, User } from '../../entities/index.js';
import type { ContactPreference, CustomerRequestType } from '../../entities/customer-request.entity.js';
import { CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE, NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { MomoService } from '../momo/momo.service.js';

/** Une demande est adressée à quelques artisans pertinents, pas à toute la place de marché. */
const MAX_TARGETED_ARTISANS = 5;
const AUTO_DISTRIBUTION_MIN_SCORE = 70;
const MAX_AUTOMATIC_REMINDERS = 2;
const MAX_REQUEST_PHOTOS = 5;
const ALLOWED_PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const CUSTOMER_REQUEST_FOLLOW_UP_DELAY_HOURS = 24;

function normalize(value?: string | null): string {
  return (value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

function looselyMatches(first: string, second: string): boolean {
  if (!first || !second) return false;
  return first === second || first.includes(second) || second.includes(first);
}

/** Score de pertinence : métier (50), proximité (25), fiabilité (10), disponibilité (5), budget (10). */
export function scoreArtisanForRequest(
  request: Pick<CustomerRequest, 'category' | 'city' | 'neighborhood' | 'budgetMin' | 'budgetMax' | 'requestedDate'>,
  context: {
    artisan: { location?: string | null };
    shops: Pick<Shop, 'city' | 'neighborhood' | 'category' | 'verifiedBadge' | 'identityVerified' | 'availability' | 'successfulSales'>[];
    categories: string[];
    prices: { min: number; max: number; estimatedDays?: number }[];
    averageRating: number | null;
  },
): number {
  const wantedCategory = normalize(request.category);
  const wantedCity = normalize(request.city);
  const wantedNeighborhood = normalize(request.neighborhood);

  const artisanCategories = [...context.categories, ...context.shops.map((shop) => shop.category)]
    .filter(Boolean)
    .map((value) => normalize(value));
  const artisanCities = [context.artisan.location, ...context.shops.map((shop) => shop.city)]
    .filter(Boolean)
    .map((value) => normalize(value));
  const artisanNeighborhoods = context.shops.map((shop) => normalize(shop.neighborhood)).filter(Boolean);

  const categoryScore = artisanCategories.some((value) => looselyMatches(value, wantedCategory)) ? 50 : 0;
  // Sans métier correspondant, la demande n'est pas adressée à cet artisan.
  if (!categoryScore) return 0;

  const cityScore = artisanCities.some((value) => looselyMatches(value, wantedCity)) ? 20 : 0;
  const neighborhoodScore = wantedNeighborhood && artisanNeighborhoods.some((value) => looselyMatches(value, wantedNeighborhood)) ? 5 : 0;
  const identityScore = context.shops.some((shop) => shop.identityVerified) ? 4 : context.shops.some((shop) => shop.verifiedBadge) ? 3 : 0;
  const salesScore = context.shops.some((shop) => shop.successfulSales >= 20) ? 3 : context.shops.some((shop) => shop.successfulSales >= 5) ? 2 : context.shops.some((shop) => shop.successfulSales > 0) ? 1 : 0;
  const ratingScore = context.averageRating === null ? 1 : context.averageRating >= 4.7 ? 3 : context.averageRating >= 4 ? 2 : context.averageRating >= 3 ? 1 : 0;
  const availability = context.shops.some((shop) => shop.availability === 'available')
    ? 'available'
    : context.shops.some((shop) => shop.availability === 'busy')
      ? 'busy'
      : context.shops.length ? 'unavailable' : 'available';
  let availabilityScore = availability === 'available' ? 5 : availability === 'busy' ? 2 : 0;
  if (request.requestedDate && context.prices.some((price) => price.estimatedDays !== undefined)) {
    const daysUntilWanted = Math.ceil((new Date(request.requestedDate).getTime() - Date.now()) / 86400000);
    if (daysUntilWanted >= 0 && context.prices.every((price) => price.estimatedDays !== undefined && price.estimatedDays > daysUntilWanted)) availabilityScore = 0;
  }

  let budgetScore = 5;
  const budgetMin = Number(request.budgetMin ?? 0);
  const budgetMax = Number(request.budgetMax ?? 0);
  if (context.prices.length && (budgetMin > 0 || budgetMax > 0)) {
    const overlapsBudget = context.prices.some((price) => (!budgetMax || price.min <= budgetMax) && (!budgetMin || price.max >= budgetMin));
    budgetScore = overlapsBudget ? 10 : 0;
  }

  return categoryScore + cityScore + neighborhoodScore + identityScore + salesScore + ratingScore + availabilityScore + budgetScore;
}

@Injectable()
export class CustomerRequestsService {
  constructor(
    @InjectRepository(CustomerRequest) private readonly requests: Repository<CustomerRequest>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Service) private readonly services: Repository<Service>,
    @InjectRepository(ServiceReview) private readonly serviceReviews: Repository<ServiceReview>,
    @InjectRepository(Shop) private readonly shops: Repository<Shop>,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly subscriptions: SubscriptionsService,
    private readonly momo: MomoService,
  ) {}

  async create(clientId: string, data: { category: string; city: string; district?: string; neighborhood?: string; description: string; budgetMin?: number; budgetMax?: number; requestedDate?: string; contactPreference?: ContactPreference; contactPhone?: string; requestType?: CustomerRequestType; organizationName?: string; requestedQuantity?: number }, options?: { deferDistribution?: boolean }) {
    if (isDemoMode()) {
      throw new ForbiddenException('La publication de demandes est désactivée en mode démonstration');
    }
    if (!data.category?.trim() || !data.city?.trim() || !data.description?.trim() || data.description.trim().length < 20) {
      throw new BadRequestException('La catégorie, la ville et une description de 20 caractères sont requises');
    }
    const requestType = data.requestType ?? 'personal';
    if (requestType !== 'personal' && requestType !== 'business') {
      throw new BadRequestException('Type de demande invalide');
    }
    if (requestType === 'business' && !data.organizationName?.trim()) {
      throw new BadRequestException('Le nom de l’entreprise est obligatoire pour une demande B2B');
    }
    if (data.requestedQuantity !== undefined && (!Number.isInteger(data.requestedQuantity) || data.requestedQuantity < 1)) {
      throw new BadRequestException('La quantité doit être un entier supérieur à zéro');
    }
    if (requestType === 'business' && data.requestedQuantity === undefined) {
      throw new BadRequestException('La quantité souhaitée est obligatoire pour une demande B2B');
    }
    const contactPreference = data.contactPreference ?? 'platform';
    if (contactPreference !== 'platform' && !data.contactPhone?.trim()) {
      throw new BadRequestException('Indiquez le numéro WhatsApp à utiliser pour vous joindre');
    }
    const request = await this.requests.save(this.requests.create({
      clientId,
      requestType,
      organizationName: requestType === 'business' ? data.organizationName!.trim() : null,
      requestedQuantity: requestType === 'business' ? data.requestedQuantity! : null,
      category: data.category.trim(),
      city: data.city.trim(),
      district: data.district?.trim() || null,
      neighborhood: data.neighborhood?.trim() || null,
      description: data.description.trim(),
      budgetMin: data.budgetMin ?? null,
      budgetMax: data.budgetMax ?? null,
      requestedDate: data.requestedDate || null,
      contactPreference,
      contactPhone: contactPreference === 'platform' ? null : data.contactPhone!.trim(),
      fileUrls: [],
      status: 'new',
      isDemo: isDemoMode(),
      contactedArtisanIds: [],
      responses: [],
    }));

    const targets = requestType === 'business' || options?.deferDistribution ? [] : await this.selectArtisansForRequest(request);
    request.contactedArtisanIds = targets.map((target) => target.id);
    await this.requests.save(request);

    const deadline = request.requestedDate ? ` (souhaité pour le ${new Date(request.requestedDate).toLocaleDateString('fr-FR')})` : '';
    const summary = `${request.category} à ${request.neighborhood ? `${request.neighborhood}, ` : ''}${request.city}${deadline} : ${request.description.slice(0, 140)}${request.description.length > 140 ? '…' : ''}`;
    if (requestType === 'business') {
      await this.notifications.notifyAdmins({
        title: 'Demande B2B à examiner',
        content: `Brief professionnel de ${request.organizationName} : ${request.requestedQuantity} unité(s) de ${request.category} à ${request.city}. Sélectionnez les artisans adaptés avant transmission.`,
        link: '/admin/customer-requests',
        relatedId: request.id,
      }).catch(() => undefined);
    } else if (!targets.length && !options?.deferDistribution) {
      await this.notifications.notifyAdmins({
        title: 'Demande client sans artisan correspondant',
        content: `${summary}\nAucun artisan actif ne correspond au métier demandé. Un suivi manuel est nécessaire.`,
        link: '/admin/customer-requests',
        relatedId: request.id,
      }).catch(() => undefined);
    }
    for (const artisan of targets) {
      await this.notifications.notify({
        recipientId: artisan.id,
        type: 'new_order',
        title: 'Nouvelle demande client pour vous',
        content: summary,
        link: '/artisan/customer-requests',
        relatedId: request.id,
      }).catch(() => undefined);

    }

    return request;
  }

  async findBusinessCandidatesForAdmin(requestId: string) {
    const request = await this.requests.findOne({ where: { id: requestId, requestType: 'business', status: 'new' } });
    if (!request) throw new NotFoundException('Brief B2B en attente introuvable');
    const candidates = await this.selectArtisansForRequest(request);
    return candidates.map((artisan) => ({ id: artisan.id, name: artisan.name, location: artisan.location }));
  }

  async assignBusinessArtisans(requestId: string, artisanIds: string[]) {
    const request = await this.requests.findOne({ where: { id: requestId, requestType: 'business', status: 'new' } });
    if (!request) throw new NotFoundException('Brief B2B en attente introuvable');
    const selectedIds = [...new Set((artisanIds ?? []).filter((id) => typeof id === 'string' && id.trim()))];
    if (!selectedIds.length || selectedIds.length > MAX_TARGETED_ARTISANS) {
      throw new BadRequestException(`Sélectionnez entre 1 et ${MAX_TARGETED_ARTISANS} artisans`);
    }

    const candidates = await this.selectArtisansForRequest(request);
    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    if (selectedIds.some((id) => !candidateIds.has(id))) {
      throw new BadRequestException('La sélection contient un artisan qui ne correspond pas aux critères du brief');
    }

    const selectedArtisans = candidates.filter((artisan) => selectedIds.includes(artisan.id));
    request.contactedArtisanIds = selectedArtisans.map((artisan) => artisan.id);
    request.status = 'contacted';
    await this.requests.save(request);

    const summary = `Brief B2B de ${request.organizationName} : ${request.requestedQuantity} unité(s) de ${request.category} à ${request.city}. Consultez la demande et répondez avec votre proposition.`;
    await Promise.all(selectedArtisans.map(async (artisan) => {
      try {
        await this.notifications.notify({
          recipientId: artisan.id,
          type: 'new_order',
          title: 'Nouvelle opportunité professionnelle B2B',
          content: summary,
          link: '/artisan/customer-requests',
          relatedId: request.id,
        });
      } catch {
        // Une notification ne doit pas annuler l’assignation.
      }
    }));

    return { success: true, contactedArtisanIds: request.contactedArtisanIds };
  }

  async distributeForAgent(requestId: string, artisanIds?: string[]) {
    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.status !== 'new') throw new BadRequestException('Cette demande n’est plus en attente de distribution');

    const existingIds = request.contactedArtisanIds ?? [];
    if (!artisanIds?.length && existingIds.length) {
      return { success: true, contactedArtisanIds: existingIds, alreadyDistributed: true };
    }

    const candidates = await this.selectArtisansForRequest(request);
    const selectedIds = artisanIds?.length
      ? [...new Set(artisanIds.filter((id) => typeof id === 'string' && id.trim()))]
      : candidates.map((artisan) => artisan.id);
    if (!selectedIds.length || selectedIds.length > MAX_TARGETED_ARTISANS) {
      throw new BadRequestException(`Sélectionnez entre 1 et ${MAX_TARGETED_ARTISANS} artisans`);
    }

    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    if (selectedIds.some((id) => !candidateIds.has(id))) {
      throw new BadRequestException('La sélection contient un artisan qui ne correspond pas aux critères');
    }

    const selected = candidates.filter((artisan) => selectedIds.includes(artisan.id));
    request.contactedArtisanIds = selected.map((artisan) => artisan.id);
    if (request.requestType === 'business') request.status = 'contacted';
    await this.requests.save(request);

    const isBusinessRequest = request.requestType === 'business';
    const summary = isBusinessRequest
      ? `Brief B2B de ${request.organizationName} : ${request.requestedQuantity} unité(s) de ${request.category} à ${request.city}. Consultez la demande et répondez avec votre proposition.`
      : `${request.category} à ${request.neighborhood ? `${request.neighborhood}, ` : ''}${request.city} : ${request.description.slice(0, 140)}`;
    await Promise.all(selected.map(async (artisan) => {
      try {
        await this.notifications.notify({
          recipientId: artisan.id,
          type: 'new_order',
          title: isBusinessRequest ? 'Nouvelle opportunité professionnelle B2B' : 'Nouvelle demande client pour vous',
          content: summary,
          link: '/artisan/customer-requests',
          relatedId: request.id,
        });
      } catch {
        // Une notification ne doit pas annuler la distribution.
      }
    }));

    return { success: true, contactedArtisanIds: request.contactedArtisanIds, alreadyDistributed: false };
  }

  async autoDistributeForQualification(requestId: string, execute: boolean) {
    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.requestType !== 'personal' || request.status !== 'new') {
      return { status: 'review_required' as const, confidence: null, candidateCount: 0 };
    }
    if (request.contactedArtisanIds?.length) {
      return { status: 'completed' as const, confidence: 100, candidateCount: request.contactedArtisanIds.length };
    }

    const ranked = await this.rankArtisansForRequest(request);
    const eligible = ranked.filter((candidate) => candidate.score >= AUTO_DISTRIBUTION_MIN_SCORE);
    if (!eligible.length) {
      return {
        status: ranked.length ? 'review_required' as const : 'no_match' as const,
        confidence: ranked[0]?.score ?? 0,
        candidateCount: ranked.length,
      };
    }
    if (!execute) {
      return { status: 'review_required' as const, confidence: eligible[0].score, candidateCount: eligible.length };
    }

    const result = await this.distributeForAgent(requestId, eligible.map(({ artisan }) => artisan.id));
    return {
      status: 'completed' as const,
      confidence: eligible[0].score,
      candidateCount: result.contactedArtisanIds.length,
    };
  }

  /**
   * Sélectionne les 5 artisans les plus pertinents (métier, ville, quartier, vérification).
   * Sans correspondance, la demande reste visible dans les opportunités plutôt que d'être
   * envoyée à tout le monde.
   */
  private async selectArtisansForRequest(request: CustomerRequest, candidateArtisanIds?: string[]): Promise<User[]> {
    return (await this.rankArtisansForRequest(request, candidateArtisanIds)).map(({ artisan }) => artisan);
  }

  private async rankArtisansForRequest(request: CustomerRequest, candidateArtisanIds?: string[]): Promise<Array<{ artisan: User; score: number }>> {
    const artisans = await this.users.find({
      where: { role: 'artisan', isActive: true, ...(candidateArtisanIds?.length ? { id: In(candidateArtisanIds) } : {}) },
    });
    if (!artisans.length) return [];

    const artisanIds = artisans.map((artisan) => artisan.id);
    const [shops, listings, services, premiumIds, reviews] = await Promise.all([
      this.shops.find({ where: { sellerId: In(artisanIds), status: 'active' } }),
      this.listings.find({ where: { sellerId: In(artisanIds), status: 'active', ...(isDemoMode() ? {} : { isDemo: false }) } }),
      this.services.find({ where: { status: 'approved', ...(isDemoMode() ? {} : { isDemo: false }) }, relations: { artisan: true } }),
      this.subscriptions.findPremiumUserIds(artisanIds),
      this.serviceReviews.find({ where: { recipientId: In(artisanIds), verified: true } }),
    ]);

    return artisans
      .map((artisan) => ({
        artisan,
        premium: premiumIds.has(artisan.id),
        score: scoreArtisanForRequest(request, {
          artisan,
          shops: shops.filter((shop) => shop.sellerId === artisan.id),
          categories: [
            ...listings.filter((listing) => listing.sellerId === artisan.id).map((listing) => listing.category),
            ...services.filter((service) => service.artisan?.id === artisan.id).map((service) => service.category),
          ],
          prices: [
            ...listings.filter((listing) => listing.sellerId === artisan.id && listing.type === 'service').map((listing) => ({ min: Number(listing.price), max: Number(listing.price) })),
            ...services.filter((service) => service.artisan?.id === artisan.id).map((service) => ({ min: Number(service.priceMin ?? service.price), max: Number(service.priceMax ?? service.price), estimatedDays: Number(service.estimatedDays) })),
          ],
          ...this.reviewStats(artisan.id, reviews),
        }),
      }))
      .filter((candidate) => candidate.score > 0)
      // Premium ne remplace jamais la pertinence métier : il départage à score égal.
      .sort((first, second) => second.score - first.score || Number(second.premium) - Number(first.premium))
      .slice(0, MAX_TARGETED_ARTISANS)
      .map(({ artisan, score }) => ({ artisan, score }));
  }

  private reviewStats(artisanId: string, reviews: ServiceReview[]) {
    const matchingReviews = reviews.filter((review) => review.recipientId === artisanId);
    return {
      averageRating: matchingReviews.length
        ? matchingReviews.reduce((sum, review) => sum + Number(review.rating), 0) / matchingReviews.length
        : null,
    };
  }

  async findMine(clientId: string) {
    const requests = await this.requests.find({ where: { clientId }, order: { createdAt: 'DESC' } });
    return this.enrichResponses(requests);
  }

  async findUnmatchedForAdmin() {
    const requests = await this.requests.find({
      where: [
        { status: 'new', contactedArtisanIds: '' },
        { status: 'new', contactedArtisanIds: IsNull() },
        { requestType: 'business', status: In(['new', 'contacted', 'in_progress']) },
      ],
      order: { createdAt: 'DESC' },
      take: 200,
    });
    const clients = requests.length
      ? await this.users.find({ where: requests.map((request) => ({ id: request.clientId })) })
      : [];
    const clientsById = new Map(clients.map((client) => [client.id, client]));
    return requests.map((request) => ({
      ...request,
      client: clientsById.get(request.clientId)
        ? { id: clientsById.get(request.clientId)!.id, name: clientsById.get(request.clientId)!.name, email: clientsById.get(request.clientId)!.email }
        : null,
    }));
  }

  /** Match stored unmet requests when new shops, services or listings become available. */
  async matchUnmatchedRequestsForArtisan(artisanId: string) {
    if (isDemoMode() || !artisanId) return { matchedRequests: 0, notifiedArtisans: 0 };

    const requests = await this.requests.find({
      where: { status: 'new' },
      order: { createdAt: 'ASC' },
      take: 200,
    });
    let matchedRequests = 0;
    let notifiedArtisans = 0;

    for (const request of requests) {
      const contactedArtisanIds = request.contactedArtisanIds ?? [];
      if (request.isDemo === true || request.requestType === 'business' || contactedArtisanIds.includes(artisanId) || contactedArtisanIds.length >= MAX_TARGETED_ARTISANS) continue;
      const target = (await this.selectArtisansForRequest(request, [artisanId]))[0];
      if (!target) continue;

      const current = await this.requests.findOne({ where: { id: request.id } });
      if (!current || current.status !== 'new' || current.requestType === 'business') continue;
      const currentRecipients = current.contactedArtisanIds ?? [];
      if (currentRecipients.includes(artisanId) || currentRecipients.length >= MAX_TARGETED_ARTISANS) continue;

      current.contactedArtisanIds = [...currentRecipients, artisanId];
      await this.requests.save(current);
      matchedRequests += 1;

      const place = current.neighborhood ? `${current.neighborhood}, ${current.city}` : current.city;
      const summary = `${current.category} à ${place}${current.requestedDate ? ` (souhaité pour le ${new Date(current.requestedDate).toLocaleDateString('fr-FR')})` : ''} : ${current.description.slice(0, 140)}${current.description.length > 140 ? '…' : ''}`;
      const title = `Une demande correspond à votre activité à ${current.neighborhood || current.city}`;
      const query = new URLSearchParams({ category: current.category, city: current.city });
      if (current.neighborhood) query.set('neighborhood', current.neighborhood);

      const results = await Promise.allSettled([this.notifications.notify({
        recipientId: artisanId,
        type: 'new_order',
        title,
        content: summary,
        link: `/artisan/customer-requests?${query}`,
        relatedId: current.id,
      })]);
      notifiedArtisans += results.filter((result) => result.status === 'fulfilled').length;
    }

    return { matchedRequests, notifiedArtisans };
  }

  /** Aggregate actual client requests so administrators can prioritize artisan recruitment. */
  async demandSummaryForAdmin() {
    const requests = await this.requests.find({
      where: { requestType: 'personal' },
      order: { createdAt: 'DESC' },
      take: 1000,
    });
    const byDemand = new Map<string, { category: string; city: string; requests: number; unmatched: number; latestRequestAt: Date }>();
    let totalRequests = 0;
    let totalUnmatched = 0;

    for (const request of requests) {
      if (request.isDemo === true) continue;
      const key = `${normalize(request.category)}::${normalize(request.city)}`;
      const group = byDemand.get(key) ?? {
        category: request.category.trim(),
        city: request.city.trim(),
        requests: 0,
        unmatched: 0,
        latestRequestAt: request.createdAt,
      };
      group.requests += 1;
      if (!(request.contactedArtisanIds ?? []).length) {
        group.unmatched += 1;
        totalUnmatched += 1;
      }
      if (request.createdAt > group.latestRequestAt) group.latestRequestAt = request.createdAt;
      byDemand.set(key, group);
      totalRequests += 1;
    }

    return {
      totalRequests,
      totalUnmatched,
      demands: [...byDemand.values()]
        .sort((first, second) => second.unmatched - first.unmatched || second.requests - first.requests || second.latestRequestAt.getTime() - first.latestRequestAt.getTime())
        .slice(0, 12),
    };
  }

  async findRequestsAwaitingResponseForAdmin() {
    const cutoff = new Date(Date.now() - CUSTOMER_REQUEST_FOLLOW_UP_DELAY_HOURS * 60 * 60 * 1000);
    const requests = await this.requests.find({
      where: { status: In(['new', 'contacted']) },
      order: { createdAt: 'ASC' },
      take: 200,
    });
    const awaiting = requests
      .filter((request) => request.isDemo !== true && request.createdAt <= cutoff)
      .map((request) => {
        const contactedArtisanIds = request.contactedArtisanIds ?? [];
        const respondedIds = new Set((request.responses ?? []).map((response) => response.artisanId));
        return {
          request,
          contactedArtisanIds,
          pendingArtisanIds: contactedArtisanIds.filter((artisanId) => !respondedIds.has(artisanId)),
        };
      })
      .filter((item) => item.pendingArtisanIds.length > 0);
    const pendingArtisanIds = [...new Set(awaiting.flatMap((item) => item.pendingArtisanIds))];
    const [clients, artisans] = awaiting.length
      ? await Promise.all([
          this.users.find({ where: awaiting.map(({ request }) => ({ id: request.clientId })) }),
          this.users.find({ where: pendingArtisanIds.map((id) => ({ id })) }),
        ])
      : [[], []];
    const clientsById = new Map(clients.map((client) => [client.id, client]));
    const artisansById = new Map(artisans.map((artisan) => [artisan.id, artisan]));

    return Promise.all(awaiting.map(async ({ request, contactedArtisanIds, pendingArtisanIds }) => {
      const reminderStates = await Promise.all(pendingArtisanIds.map(async (artisanId) => ({
        artisanId,
        recentlyReminded: await this.notifications.hasRecent(
          artisanId,
          request.id,
          CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE,
          cutoff,
        ),
      })));
      return {
        ...request,
        contactedArtisanIds,
        pendingArtisanIds,
        relaunchableArtisanIds: reminderStates.filter((state) => !state.recentlyReminded).map((state) => state.artisanId),
        pendingArtisans: pendingArtisanIds.map((artisanId) => ({
          id: artisanId,
          name: artisansById.get(artisanId)?.name ?? null,
        })),
        client: clientsById.get(request.clientId)
          ? { id: clientsById.get(request.clientId)!.id, name: clientsById.get(request.clientId)!.name, email: clientsById.get(request.clientId)!.email }
          : null,
      };
    }));
  }

  async remindUnansweredArtisans(requestId: string) {
    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.isDemo === true) throw new BadRequestException('Les demandes de démonstration ne peuvent pas être relancées');
    if (!['new', 'contacted'].includes(request.status)) throw new BadRequestException('Cette demande n’est plus en attente de réponse');

    const cutoff = new Date(Date.now() - CUSTOMER_REQUEST_FOLLOW_UP_DELAY_HOURS * 60 * 60 * 1000);
    if (request.createdAt > cutoff) throw new BadRequestException('La relance est disponible après 24 heures sans réponse');

    const respondedIds = new Set((request.responses ?? []).map((response) => response.artisanId));
    const pendingArtisanIds = (request.contactedArtisanIds ?? []).filter((artisanId) => !respondedIds.has(artisanId));
    const eligibleArtisanIds = await Promise.all(pendingArtisanIds.map(async (artisanId) => (
      await this.notifications.hasRecent(artisanId, request.id, CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE, cutoff)
        ? null
        : artisanId
    )));
    const recipients = eligibleArtisanIds.filter((artisanId): artisanId is string => artisanId !== null);
    if (!recipients.length) throw new BadRequestException('Aucun artisan ne peut être relancé pour le moment');

    const summary = `${request.category} à ${request.neighborhood ? `${request.neighborhood}, ` : ''}${request.city}`;
    const results = await Promise.allSettled(recipients.map((recipientId) => this.notifications.notify({
      recipientId,
      type: 'new_order',
      title: CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE,
      content: `Rappel : une demande client correspondant à votre métier attend toujours votre réponse. ${summary}. Consultez la demande et répondez si vous êtes disponible.`,
      link: '/artisan/customer-requests',
      relatedId: request.id,
    })));
    const notifiedCount = results.filter((result) => result.status === 'fulfilled').length;
    return { success: notifiedCount > 0, notifiedCount, pendingCount: pendingArtisanIds.length };
  }

  async processAutomaticFollowUps(execute: boolean) {
    const now = new Date();
    const cooldownCutoff = new Date(now.getTime() - CUSTOMER_REQUEST_FOLLOW_UP_DELAY_HOURS * 60 * 60 * 1000);
    const requests = await this.requests.find({
      where: {
        requestType: 'personal',
        status: In(['new', 'contacted']),
        createdAt: LessThanOrEqual(cooldownCutoff),
        automaticReminderCount: LessThan(MAX_AUTOMATIC_REMINDERS),
      },
      order: { createdAt: 'ASC' },
      take: 200,
    });
    let eligibleRequests = 0;
    let notifiedRequests = 0;
    let notifiedArtisans = 0;
    let failedNotifications = 0;
    const actions: Array<{ requestId: string; eligibleArtisans: number; notifiedArtisans: number; failedNotifications: number }> = [];

    for (const request of requests) {
      if (request.isDemo === true || (request.lastAutomaticReminderAt && request.lastAutomaticReminderAt > cooldownCutoff)) continue;
      const respondedIds = new Set((request.responses ?? []).map((response) => response.artisanId));
      const pendingArtisanIds = (request.contactedArtisanIds ?? []).filter((artisanId) => !respondedIds.has(artisanId));
      const recipients = await Promise.all(pendingArtisanIds.map(async (artisanId) => (
        await this.notifications.hasRecent(artisanId, request.id, CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE, cooldownCutoff)
          ? null
          : artisanId
      )));
      const eligibleArtisanIds = recipients.filter((artisanId): artisanId is string => artisanId !== null);
      if (!eligibleArtisanIds.length) continue;
      if (!execute) {
        eligibleRequests += 1;
        actions.push({
          requestId: request.id,
          eligibleArtisans: eligibleArtisanIds.length,
          notifiedArtisans: 0,
          failedNotifications: 0,
        });
        continue;
      }

      const claim = await this.requests.createQueryBuilder()
        .update(CustomerRequest)
        .set({
          automaticReminderCount: () => '"automaticReminderCount" + 1',
          lastAutomaticReminderAt: now,
        })
        .where('"id" = :id', { id: request.id })
        .andWhere('"status" IN (:...statuses)', { statuses: ['new', 'contacted'] })
        .andWhere('"requestType" = :requestType', { requestType: 'personal' })
        .andWhere('"automaticReminderCount" < :maxCount', { maxCount: MAX_AUTOMATIC_REMINDERS })
        .andWhere('("lastAutomaticReminderAt" IS NULL OR "lastAutomaticReminderAt" <= :cutoff)', { cutoff: cooldownCutoff })
        .execute();
      if (claim.affected !== 1) continue;
      eligibleRequests += 1;

      const summary = `${request.category} à ${request.neighborhood ? `${request.neighborhood}, ` : ''}${request.city}`;
      const results = await Promise.allSettled(eligibleArtisanIds.map((recipientId) => this.notifications.notify({
        recipientId,
        type: 'new_order',
        title: CUSTOMER_REQUEST_FOLLOW_UP_NOTIFICATION_TITLE,
        content: `Rappel : une demande client correspondant à votre métier attend toujours votre réponse. ${summary}. Consultez la demande et répondez si vous êtes disponible.`,
        link: '/artisan/customer-requests',
        relatedId: request.id,
      })));
      const sent = results.filter((result) => result.status === 'fulfilled').length;
      const failed = results.length - sent;
      notifiedArtisans += sent;
      failedNotifications += failed;
      actions.push({
        requestId: request.id,
        eligibleArtisans: eligibleArtisanIds.length,
        notifiedArtisans: sent,
        failedNotifications: failed,
      });
      if (sent) {
        notifiedRequests += 1;
      } else {
        await this.requests.createQueryBuilder()
          .update(CustomerRequest)
          .set({
            automaticReminderCount: () => '"automaticReminderCount" - 1',
            lastAutomaticReminderAt: null,
          })
          .where('"id" = :id', { id: request.id })
          .andWhere('"lastAutomaticReminderAt" = :lastReminderAt', { lastReminderAt: now })
          .execute();
      }
    }

    return { eligibleRequests, notifiedRequests, notifiedArtisans, failedNotifications, actions };
  }

  async replyAsAdmin(requestId: string, message: string) {
    const reply = message?.trim();
    if (!reply) throw new BadRequestException('La réponse est obligatoire');
    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.requestType !== 'business' && (request.contactedArtisanIds ?? []).length > 0) {
      throw new BadRequestException('Un artisan a déjà été ciblé pour cette demande');
    }

    request.adminReply = reply;
    request.adminRepliedAt = new Date();
    await this.requests.save(request);
    await this.notifications.notify({
      recipientId: request.clientId,
      type: 'order_status',
      title: 'Réponse de l’équipe ArtisanConnect',
      content: reply,
      link: '/customer-requests',
      relatedId: request.id,
    }).catch(() => undefined);

    return { success: true, adminReply: request.adminReply, adminRepliedAt: request.adminRepliedAt };
  }

  async findOpenForArtisan(artisanId: string, category?: string, city?: string) {
    const requests = await this.requests.find({
      where: [{ status: 'new' }, { status: 'contacted' }, { status: 'in_progress' }],
      order: { createdAt: 'DESC' },
      take: 100,
    });

    const artisan = await this.users.findOne({ where: { id: artisanId } });
    const [shops, listings, services, reviews] = await Promise.all([
      this.shops.find({ where: { sellerId: artisanId, status: 'active' } }),
      this.listings.find({ where: { sellerId: artisanId, status: 'active', ...(isDemoMode() ? {} : { isDemo: false }) } }),
      this.services.find({ where: { artisan: { id: artisanId }, status: 'approved', ...(isDemoMode() ? {} : { isDemo: false }) } }),
      this.serviceReviews.find({ where: { recipientId: artisanId, verified: true } }),
    ]);
    const context = {
      artisan: { location: artisan?.location ?? null },
      shops,
      categories: [...listings.map((listing) => listing.category), ...services.map((service) => service.category)],
      prices: [
        ...listings.filter((listing) => listing.type === 'service').map((listing) => ({ min: Number(listing.price), max: Number(listing.price) })),
        ...services.map((service) => ({ min: Number(service.priceMin ?? service.price), max: Number(service.priceMax ?? service.price), estimatedDays: Number(service.estimatedDays) })),
      ],
      ...this.reviewStats(artisanId, reviews),
    };

    const normalizedCategory = normalize(category);
    const normalizedCity = normalize(city);
    const clientIds = [...new Set(requests.map((request) => request.clientId))];
    const clients = clientIds.length ? await this.users.find({ where: { id: In(clientIds) } }) : [];
    const clientsById = new Map(clients.map((client) => [client.id, client]));

    return requests
      .filter((request) => {
        if (request.requestType === 'business' && !(request.contactedArtisanIds ?? []).includes(artisanId)) return false;
        // Une fois l'accord conclu, seuls les artisans ayant répondu voient encore la demande.
        if (request.status === 'in_progress' && !(request.responses ?? []).some((response) => response.artisanId === artisanId)) return false;
        if (normalizedCategory && !normalize(request.category).includes(normalizedCategory)) return false;
        if (normalizedCity && !normalize(request.city).includes(normalizedCity)) return false;
        const alreadyAnswered = (request.responses ?? []).some((response) => response.artisanId === artisanId);
        return alreadyAnswered || scoreArtisanForRequest(request, context) > 0;
      })
      .map(({ responses, ...request }) => {
        const myResponse = (responses ?? []).find((response) => response.artisanId === artisanId) ?? null;
        const awarded = request.status === 'in_progress';
        const client = clientsById.get(request.clientId);
        return {
          ...request,
          client: {
            name: client?.name ?? null,
            contactPreference: request.contactPreference,
            contactPhone: request.contactPreference === 'whatsapp' || request.contactPreference === 'both'
              ? request.contactPhone
              : null,
          },
          // « Adressée » = l'artisan fait partie des destinataires retenus lors de la création.
          targeted: (request.contactedArtisanIds ?? []).includes(artisanId),
          alreadyAnswered: Boolean(myResponse),
          myResponse,
          awarded,
          awardedToMe: awarded && myResponse?.status === 'accepted',
          matchScore: Math.min(100, scoreArtisanForRequest(request, context)),
        };
      })
      .sort(
        (first, second) =>
          Number(first.awarded && !first.awardedToMe) - Number(second.awarded && !second.awardedToMe) ||
          Number(second.targeted) - Number(first.targeted) ||
          (second.matchScore ?? 0) - (first.matchScore ?? 0) ||
          new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
      );
  }

  async statsForArtisan(artisanId: string) {
    const requests = await this.requests.find();
    // Le dénominateur est le nombre de demandes réellement adressées à cet artisan.
    const received = requests.filter((request) => (request.contactedArtisanIds ?? []).includes(artisanId));
    const responded = received.filter((request) => (request.responses ?? []).some((response) => response.artisanId === artisanId));

    const responseTimes = received.flatMap((request) => {
      const requestTime = new Date(request.createdAt).getTime();
      return (request.responses ?? [])
        .filter((response) => response.artisanId === artisanId && response.createdAt)
        .map((response) => {
          const responseTime = new Date(response.createdAt).getTime();
          if (Number.isNaN(requestTime) || Number.isNaN(responseTime) || responseTime < requestTime) return null;
          return (responseTime - requestTime) / 60000;
        })
        .filter((value): value is number => value !== null);
    });

    const averageResponseMinutes = responseTimes.length
      ? Math.round(responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length)
      : 0;

    return {
      requestsReceived: received.length,
      responsesSent: responded.length,
      openRequests: received.filter((request) => request.status === 'new' || request.status === 'contacted').length,
      averageResponseMinutes,
    };
  }

  /** Historique de réponse public, calculé sur les seules demandes adressées à l'artisan. */
  async publicStatsForArtisan(artisanId: string) {
    const requests = (await this.requests.find()).filter((request) =>
      (request.contactedArtisanIds ?? []).includes(artisanId),
    );
    const responses = requests.flatMap((request) =>
      (request.responses ?? [])
        .filter((response) => response.artisanId === artisanId && response.createdAt)
        .map((response) => ({ requestCreatedAt: request.createdAt, createdAt: response.createdAt })),
    );

    const delays = responses
      .map(({ requestCreatedAt, createdAt }) => {
        const requestTime = new Date(requestCreatedAt).getTime();
        const responseTime = new Date(createdAt).getTime();
        if (Number.isNaN(requestTime) || Number.isNaN(responseTime) || responseTime < requestTime) return null;
        return (responseTime - requestTime) / 60000;
      })
      .filter((value): value is number => value !== null);

    const lastResponseAt = responses.length
      ? responses.map((response) => response.createdAt).sort().at(-1)!
      : null;

    return {
      requestsReceived: requests.length,
      responsesSent: responses.length,
      responseRate: requests.length ? Math.round((responses.length / requests.length) * 100) : 0,
      averageResponseMinutes: delays.length ? Math.round(delays.reduce((sum, value) => sum + value, 0) / delays.length) : 0,
      lastResponseAt,
    };
  }

  private async enrichResponses(requests: CustomerRequest[]) {
    const ids = [...new Set(requests.flatMap((request) => (request.responses ?? []).map((response) => response.artisanId)))];
    if (!ids.length) return requests;
    const artisans = await this.users.find({ where: ids.map((id) => ({ id })) });
    const byId = new Map(artisans.map((artisan) => [artisan.id, artisan]));
    return requests.map((request) => ({ ...request, responses: (request.responses ?? []).map((response) => ({ ...response, artisan: byId.get(response.artisanId) ? { id: byId.get(response.artisanId)!.id, name: byId.get(response.artisanId)!.name, phone: byId.get(response.artisanId)!.phone, whatsappPhone: byId.get(response.artisanId)!.whatsappPhone } : null })) }));
  }

  async respond(artisanId: string, id: string, data: { price?: number; days?: number; message: string }) {
    if (!data.message?.trim()) throw new BadRequestException('Un message est requis');
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.status !== 'new' && request.status !== 'contacted') throw new BadRequestException('Cette demande n’est plus ouverte');
    const responses = [...(request.responses ?? [])];
    if (responses.some((response) => response.artisanId === artisanId)) throw new BadRequestException('Vous avez déjà répondu à cette demande');
    responses.push({ artisanId, price: data.price, days: data.days, message: data.message.trim(), createdAt: new Date().toISOString() });
    request.responses = responses;
    request.contactedArtisanIds = [...new Set([...(request.contactedArtisanIds ?? []), artisanId])];
    request.status = 'contacted';
    await this.requests.save(request);
    await this.notifications.notify({ recipientId: request.clientId, type: 'order_status', title: 'Un artisan a répondu à votre demande', content: data.message.trim(), link: '/customer-requests', relatedId: request.id });
    return request;
  }

  /** L'artisan ajuste son offre, y compris le prix convenu après discussion avec le client. */
  async updateResponse(artisanId: string, id: string, data: { price?: number; days?: number; message?: string }) {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    const current = (request.responses ?? []).find((response) => response.artisanId === artisanId);
    if (!current) throw new NotFoundException('Vous n’avez pas encore répondu à cette demande');
    if (request.status === 'completed') throw new BadRequestException('Cette demande est clôturée');
    if (request.paymentStatus && request.paymentStatus !== 'unpaid') throw new BadRequestException('Le paiement est déjà engagé : le prix ne peut plus être modifié');
    if (request.status === 'in_progress' && current.status !== 'accepted') throw new BadRequestException('Offre déjà pourvue : le client a retenu un autre artisan');
    if (data.price !== undefined && (!Number.isFinite(data.price) || data.price < 0)) throw new BadRequestException('Prix invalide');
    if (data.days !== undefined && (!Number.isFinite(data.days) || data.days < 1)) throw new BadRequestException('Délai invalide');

    const updated = {
      ...current,
      price: data.price ?? current.price,
      days: data.days ?? current.days,
      message: data.message?.trim() || current.message,
      // Une offre refusée puis modifiée redevient une proposition à étudier.
      status: current.status === 'rejected' ? undefined : current.status,
      updatedAt: new Date().toISOString(),
    };
    request.responses = (request.responses ?? []).map((response) => (response.artisanId === artisanId ? updated : response));
    await this.requests.save(request);

    const terms = [updated.price !== undefined ? `${updated.price} FCFA` : 'prix à convenir', updated.days ? `${updated.days} jours` : null].filter(Boolean).join(' · ');
    await this.notifications.notify({
      recipientId: request.clientId,
      type: 'order_status',
      title: 'Un artisan a modifié son offre',
      content: `Nouvelle offre : ${terms}. ${updated.message}`,
      link: '/customer-requests',
      relatedId: request.id,
    });
    return request;
  }

  async decideResponse(clientId: string, requestId: string, artisanId: string, decision: 'accepted' | 'rejected') {
    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.clientId !== clientId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    const response = (request.responses ?? []).find((item) => item.artisanId === artisanId);
    if (!response) throw new NotFoundException('Réponse artisan introuvable');
    if (decision === 'accepted' && request.status === 'in_progress' && response.status !== 'accepted') {
      throw new BadRequestException('Vous avez déjà retenu un artisan pour cette demande');
    }
    request.responses = (request.responses ?? []).map((item) => ({
      ...item,
      status: item.artisanId === artisanId ? decision : item.status,
    }));
    if (decision === 'accepted') request.status = 'in_progress';
    await this.requests.save(request);
    await this.notifications.notify({
      recipientId: artisanId,
      type: 'order_status',
      title: decision === 'accepted' ? 'Votre proposition a été acceptée' : 'Votre proposition a été refusée',
      content: decision === 'accepted' ? 'Le client souhaite poursuivre avec vous.' : 'Le client a choisi une autre proposition.',
      link: `/artisan/customer-requests`,
      relatedId: request.id,
    });
    if (decision === 'accepted') {
      const others = (request.responses ?? []).filter((item) => item.artisanId !== artisanId);
      await Promise.all(others.map((item) => this.notifications.notify({
        recipientId: item.artisanId,
        type: 'order_status',
        title: 'Offre déjà pourvue',
        content: `Le client a retenu un autre artisan pour la demande ${request.category} à ${request.city}.`,
        link: '/artisan/customer-requests',
        relatedId: request.id,
      })));
    }
    return request;
  }

  async findOneForUser(userId: string, id: string) {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.clientId !== userId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    return request;
  }

  private async findAwarded(id: string) {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    const accepted = (request.responses ?? []).find((response) => response.status === 'accepted');
    if (request.status !== 'in_progress' || !accepted) throw new BadRequestException('Aucun artisan n’a encore été retenu pour cette demande');
    return { request, accepted };
  }

  /** L'artisan retenu signale que le travail est terminé : le client peut alors payer. */
  async markDelivered(artisanId: string, id: string) {
    const { request, accepted } = await this.findAwarded(id);
    if (accepted.artisanId !== artisanId) throw new ForbiddenException('Seul l’artisan retenu peut déclarer la livraison');
    if (!accepted.price || accepted.price <= 0) throw new BadRequestException('Fixez d’abord le prix convenu avant de déclarer la livraison');
    request.deliveredAt = new Date();
    await this.requests.save(request);
    await this.notifications.notify({
      recipientId: request.clientId,
      type: 'order_status',
      title: 'Travail livré : paiement attendu',
      content: `L’artisan a terminé le travail (${request.category}). Montant convenu : ${accepted.price} FCFA.`,
      link: '/customer-requests',
      relatedId: request.id,
    });
    return request;
  }

  async pay(clientId: string, id: string, data: { method: 'momo' | 'cash'; payerPhone?: string }) {
    const { request, accepted } = await this.findAwarded(id);
    if (request.clientId !== clientId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    if (!request.deliveredAt) throw new BadRequestException('L’artisan n’a pas encore déclaré la livraison');
    if (request.paymentStatus === 'paid') throw new BadRequestException('Cette demande est déjà payée');
    if (data.method !== 'momo' && data.method !== 'cash') throw new BadRequestException('Moyen de paiement invalide');
    const amount = Number(accepted.price);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Le prix convenu est manquant');

    request.paymentMethod = data.method;
    request.paymentAmount = amount;
    request.paymentStatus = 'pending';
    if (data.method === 'momo') {
      const phone = String(data.payerPhone ?? '').replace(/[\s().-]/g, '');
      if (!/^\+?\d{8,15}$/.test(phone)) throw new BadRequestException('Numéro MoMo invalide');
      const result = await this.momo.initiateCollectionPayment({
        amount,
        currency: 'XAF',
        externalId: `REQ-${request.id}`,
        payerPhone: phone,
        payerMessage: 'Paiement ArtisanConnect',
        payeeNote: `Demande ${request.category}`,
      });
      if (result.status === 'FAILED') throw new BadRequestException(result.message || 'Le paiement MoMo a échoué');
      request.paymentReference = result.referenceId ?? null;
    }
    await this.requests.save(request);
    if (data.method === 'cash') {
      await this.notifications.notify({
        recipientId: accepted.artisanId,
        type: 'payment',
        title: 'Paiement en espèces à confirmer',
        content: `Le client indique vous régler ${amount} FCFA en espèces. Confirmez la réception dans vos opportunités.`,
        link: '/artisan/customer-requests',
        relatedId: request.id,
      });
    }
    return request;
  }

  async confirmMomo(clientId: string, id: string) {
    const { request, accepted } = await this.findAwarded(id);
    if (request.clientId !== clientId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    if (request.paymentMethod !== 'momo' || request.paymentStatus !== 'pending' || !request.paymentReference) throw new BadRequestException('Aucun paiement MoMo en attente');
    const result = await this.momo.getPaymentStatus(request.paymentReference);
    if (result.status === 'SUCCESS') return this.markPaid(request, accepted.artisanId);
    if (result.status === 'FAILED' || result.status === 'EXPIRED') {
      request.paymentStatus = 'unpaid';
      await this.requests.save(request);
      throw new BadRequestException('Le paiement MoMo a échoué ou expiré. Vous pouvez réessayer.');
    }
    return request;
  }

  async confirmCash(artisanId: string, id: string) {
    const { request, accepted } = await this.findAwarded(id);
    if (accepted.artisanId !== artisanId) throw new ForbiddenException('Seul l’artisan retenu peut confirmer l’encaissement');
    if (request.paymentMethod !== 'cash' || request.paymentStatus !== 'pending') throw new BadRequestException('Aucun paiement en espèces en attente');
    return this.markPaid(request, artisanId);
  }

  private async markPaid(request: CustomerRequest, artisanId: string) {
    request.paymentStatus = 'paid';
    request.paidAt = new Date();
    request.status = 'completed';
    await this.requests.save(request);
    const content = `Paiement de ${request.paymentAmount} FCFA confirmé pour la demande ${request.category} à ${request.city}.`;
    await Promise.all([
      this.notifications.notify({ recipientId: artisanId, type: 'payment', title: 'Paiement reçu', content, link: '/artisan/customer-requests', relatedId: request.id }),
      this.notifications.notify({ recipientId: request.clientId, type: 'payment', title: 'Paiement confirmé', content, link: '/customer-requests', relatedId: request.id }),
    ]);
    return request;
  }

  /** Le client clôture sa demande une fois le travail réalisé ou abandonné. */
  async complete(clientId: string, id: string) {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.clientId !== clientId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    request.status = 'completed';
    return this.requests.save(request);
  }

  async addPhotos(clientId: string, id: string, files: Express.Multer.File[]) {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Demande introuvable');
    if (request.clientId !== clientId) throw new ForbiddenException('Cette demande ne vous concerne pas');
    if (!files?.length) throw new BadRequestException('Aucune photo reçue');

    const existing = request.fileUrls ?? [];
    if (existing.length + files.length > MAX_REQUEST_PHOTOS) {
      throw new BadRequestException(`Vous pouvez joindre au maximum ${MAX_REQUEST_PHOTOS} photos`);
    }
    if (files.some((file) => !ALLOWED_PHOTO_MIME.includes(file.mimetype))) {
      throw new BadRequestException('Formats acceptés : JPEG, PNG, WebP');
    }
    if (!this.storage.isEnabled()) {
      throw new BadRequestException('Le stockage des photos n’est pas configuré.');
    }

    const uploads = await Promise.all(
      files.map((file) => this.storage.uploadBuffer(file.buffer, 'artisanconnect/customer-requests', 'image')),
    );
    request.fileUrls = [...existing, ...uploads.map((upload) => upload.url)];
    return this.requests.save(request);
  }
}
