import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { ArtisanFormalization, InstitutionalProgram, InstitutionalResource, Listing, Order, PartnershipRequest, ProgramApplication, Service, Shop, User } from '../../entities/index.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { isDemoMode } from '../../demo-mode.js';
import { normalizeGeography, normalizedGeographySql, validateGeography, type InstitutionGeography } from './institution-geography.js';
import { institutionPeriodBuckets, parseInstitutionPeriod, type InstitutionPeriod } from './institution-impact.js';

type ResourceType = 'training' | 'guide' | 'template';
type ProgramType = 'training' | 'support' | 'funding' | 'grant';
type FormalizationStatus = 'draft' | 'submitted' | 'in_review' | 'approved' | 'rejected';

@Injectable()
export class InstitutionsService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Listing) private listings: Repository<Listing>,
    @InjectRepository(Order) private orders: Repository<Order>,
    @InjectRepository(InstitutionalResource) private resources: Repository<InstitutionalResource>,
    @InjectRepository(InstitutionalProgram) private programs: Repository<InstitutionalProgram>,
    @InjectRepository(ArtisanFormalization) private formalizations: Repository<ArtisanFormalization>,
    @InjectRepository(ProgramApplication) private applications: Repository<ProgramApplication>,
    @InjectRepository(Shop) private shops: Repository<Shop>,
    @InjectRepository(Service) private services: Repository<Service>,
    @InjectRepository(PartnershipRequest) private partnershipRequests: Repository<PartnershipRequest>,
    private notificationsService: NotificationsService,
  ) {}

  async listResources() {
    return this.resources.find({ where: { published: true, ...(isDemoMode() ? {} : { isDemo: false }) }, relations: { institution: true }, order: { createdAt: 'DESC' } });
  }

  async listPartners(): Promise<Array<Pick<User, 'id' | 'name' | 'city' | 'district'>>> {
    return this.users.find({
      where: isDemoMode()
        ? { role: 'institution', isActive: true }
        : [
            { role: 'institution', isActive: true, isDemo: false },
            { role: 'institution', isActive: true, isDemo: IsNull() },
          ],
      select: { id: true, name: true, city: true, district: true },
      order: { name: 'ASC' },
    });
  }

  async createPartnershipRequest(data: {
    organizationName: string;
    contactName: string;
    email: string;
    phone?: string;
    city?: string;
    district?: string;
    message: string;
  }) {
    const organizationName = data.organizationName?.trim();
    const contactName = data.contactName?.trim();
    const email = data.email?.trim().toLowerCase();
    const message = data.message?.trim();
    if (!organizationName || !contactName || !email || !message) {
      throw new BadRequestException('Organisation, nom du contact, e-mail et message sont requis.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Adresse e-mail invalide.');
    }
    if (message.length < 30) {
      throw new BadRequestException('Décrivez votre projet de partenariat en au moins 30 caractères.');
    }
    const request = await this.partnershipRequests.save(this.partnershipRequests.create({
      organizationName,
      contactName,
      email,
      phone: data.phone?.trim() || null,
      city: data.city?.trim() || null,
      district: data.district?.trim() || null,
      message,
      status: 'pending',
    }));
    await this.notificationsService.notifyAdmins({
      title: 'Nouvelle demande de partenariat',
      content: `${organizationName} — ${contactName} souhaite devenir partenaire ArtisanConnect.`,
      link: '/admin',
      relatedId: request.id,
    }).catch(() => undefined);
    return {
      success: true,
      message: 'Votre demande de partenariat a été envoyée. L’équipe ArtisanConnect vous recontactera.',
      requestId: request.id,
    };
  }

  async listPartnershipRequests() {
    return this.partnershipRequests.find({
      relations: { reviewedBy: true },
      order: { createdAt: 'DESC' },
    });
  }

  async reviewPartnershipRequest(adminId: string, id: string, status: 'in_review' | 'approved' | 'rejected', notes?: string) {
    const request = await this.partnershipRequests.findOne({ where: { id }, relations: { reviewedBy: true } });
    if (!request) throw new NotFoundException('Demande de partenariat introuvable');
    request.status = status;
    request.adminNotes = notes?.trim() || request.adminNotes;
    request.reviewedById = adminId;
    request.reviewedAt = new Date();
    return this.partnershipRequests.save(request);
  }

  async listPrograms() {
    return this.programs.find({ where: { status: 'active', ...(isDemoMode() ? {} : { isDemo: false }) }, relations: { institution: true }, order: { createdAt: 'DESC' } });
  }

  async listMyResources(institutionId: string) {
    return this.resources.find({ where: { institution: { id: institutionId } }, relations: { institution: true }, order: { createdAt: 'DESC' } });
  }

  async listMyPrograms(institutionId: string) {
    return this.programs.find({ where: { institutionId }, relations: { institution: true }, order: { createdAt: 'DESC' } });
  }

  async createResource(userId: string, data: { title: string; description: string; type: ResourceType; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) {
    const resource = this.resources.create({ ...data, institution: { id: userId } as User, published: true, isDemo: isDemoMode() });
    return this.resources.save(resource);
  }

  async createProgram(userId: string, data: { title: string; description: string; type: ProgramType; eligibility?: string; budget?: number; interventionZone?: string; startDate?: string; endDate?: string; objectives?: string; targetBeneficiaries?: string; impactIndicators?: string[]; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) {
    const program = this.programs.create({ ...data, institution: { id: userId } as User, status: 'active', isDemo: isDemoMode() });
    return this.programs.save(program);
  }

  async updateResource(
    institutionId: string,
    resourceId: string,
    data: Partial<{ title: string; description: string; type: ResourceType; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[] }>,
  ) {
    const resource = await this.resources.findOne({
      where: { id: resourceId },
      relations: { institution: true },
    });
    if (!resource) throw new NotFoundException('Ressource introuvable');
    if (resource.institution.id !== institutionId) {
      throw new ForbiddenException('Vous ne pouvez modifier que les ressources de votre institution');
    }
    Object.assign(resource, data);
    return this.resources.save(resource);
  }

  async updateProgram(
    institutionId: string,
    programId: string,
    data: Partial<{
      title: string;
      description: string;
      type: ProgramType;
      eligibility?: string;
      budget?: number;
      interventionZone?: string;
      startDate?: string;
      endDate?: string;
      objectives?: string;
      targetBeneficiaries?: string;
      impactIndicators?: string[];
      imageUrls?: string[];
      videoUrls?: string[];
      status?: 'active' | 'closed';
    }>,
  ) {
    const program = await this.programs.findOne({ where: { id: programId } });
    if (!program) throw new NotFoundException('Programme introuvable');
    if (program.institutionId !== institutionId) {
      throw new ForbiddenException('Vous ne pouvez modifier que les programmes de votre institution');
    }
    Object.assign(program, data);
    return this.programs.save(program);
  }

  async deleteResource(institutionId: string, resourceId: string) {
    // Deletar apenas se o recurso pertence à instituição
    const result = await this.resources.delete({
      id: resourceId,
      institution: { id: institutionId }
    });
    
    if (result.affected === 0) {
      throw new ForbiddenException('Vous ne pouvez supprimer que les ressources de votre institution');
    }
    
    return result;
  }

  async deleteProgram(institutionId: string, programId: string) {
    // Deletar apenas se o programa pertence à instituição
    const result = await this.programs.delete({
      id: programId,
      institution: { id: institutionId }
    });
    
    if (result.affected === 0) {
      throw new ForbiddenException('Vous ne pouvez supprimer que les programmes de votre institution');
    }
    
    return result;
  }

  async getMyFormalization(userId: string) {
    return this.formalizations.findOne({ where: { artisan: { id: userId } }, relations: { artisan: true, reviewedBy: true } });
  }

  async updateMyFormalizationDocuments(userId: string, documentUrls: unknown) {
    if (!Array.isArray(documentUrls) || documentUrls.length > 5 ||
      documentUrls.some((url) => typeof url !== 'string' || !url.trim())) {
      throw new BadRequestException('Ajoutez jusqu’à 5 URL de justificatifs valides');
    }
    const urls = [...new Set(documentUrls.map((url) => url.trim()))];
    let record = await this.getMyFormalization(userId);
    if (!record) {
      const artisan = await this.users.findOne({ where: { id: userId } });
      if (!artisan) throw new NotFoundException('Artisan introuvable');
      record = this.formalizations.create({
        artisan,
        businessName: artisan.name?.trim() || artisan.email,
        documentsUrl: JSON.stringify(urls),
        status: 'draft',
        progress: 0,
      });
    } else {
      record.documentsUrl = JSON.stringify(urls);
    }
    return this.formalizations.save(record);
  }

  async submitFormalization(userId: string, data: { businessName: string; registrationNumber?: string; taxId?: string; documentsUrl?: string }) {
    let record = await this.getMyFormalization(userId);
    if (!record) {
      record = this.formalizations.create({ artisan: { id: userId } as User, ...data, status: 'submitted', progress: 50 });
    } else {
      Object.assign(record, data, { status: 'submitted', progress: Math.max(record.progress, 50) });
    }
    const saved = await this.formalizations.save(record);
    void this.notificationsService.notifyAdmins({
      title: 'Dossier de formalisation à examiner',
      content: `Le dossier « ${saved.businessName} » a été soumis ou mis à jour.`,
      link: '/admin',
      relatedId: saved.id,
    }).catch(() => undefined);
    return saved;
  }

  private artisanQuery(input: InstitutionGeography = {}) {
    const filters = validateGeography(input);
    const query = this.users.createQueryBuilder('u').leftJoin('u.shops', 's')
      .where("u.role = 'artisan'");
    if (!isDemoMode()) query.andWhere('u.isDemo = false');
    for (const key of ['city', 'district', 'neighborhood'] as const) {
      if (filters[key]) query.andWhere(`${normalizedGeographySql(`CASE WHEN s.id IS NULL THEN u.${key} ELSE s.${key} END`)} = :${key}`, { [key]: normalizeGeography(filters[key]) });
    }
    if (Object.keys(filters).length && !isDemoMode()) query.andWhere('s.isDemo IS DISTINCT FROM true');
    return query;
  }

  async geographyOptions() {
    return this.artisanQuery().andWhere('(s.city IS NOT NULL OR (s.id IS NULL AND u.city IS NOT NULL))')
      .andWhere(isDemoMode() ? '1 = 1' : 's.isDemo IS DISTINCT FROM true')
      .select('CASE WHEN s.id IS NULL THEN u.city ELSE s.city END', 'city')
      .addSelect('CASE WHEN s.id IS NULL THEN u.district ELSE s.district END', 'district')
      .addSelect('CASE WHEN s.id IS NULL THEN u.neighborhood ELSE s.neighborhood END', 'neighborhood')
      .distinct(true).orderBy('city', 'ASC').getRawMany<{
        city: string; district: string | null; neighborhood: string | null;
      }>();
  }

  async dashboard(institutionId: string, filters: InstitutionGeography = {}) {
    const query = this.artisanQuery(filters);
    const [totalArtisans, womenArtisans, cooperativeArtisans, artisanRows] = await Promise.all([
      query.clone().getCount(),
      query.clone().andWhere("(u.gender = 'female' OR s.isWomenLed = true)").getCount(),
      query.clone().andWhere("(u.gender = 'cooperative' OR s.isCooperative = true)").getCount(),
      Object.keys(validateGeography(filters)).length ? query.clone().select('u.id', 'id').distinct(true).getRawMany<{ id: string }>() : Promise.resolve(null),
    ]);
    const scoped = artisanRows ? { artisan: { id: In(artisanRows.map((row) => row.id)) } } : {};

    const [resources, programs, pendingApps, approvedApps, pendingForm, approvedForm] = await Promise.all([
      this.resources.count({ where: { institution: { id: institutionId } } }),
      this.programs.count({ where: { institutionId, status: 'active' } }),
      this.applications.count({
        where: [
          { program: { institutionId }, status: 'submitted', ...scoped },
          { program: { institutionId }, status: 'in_review', ...scoped },
        ],
      }),
      this.applications.count({
        where: { program: { institutionId }, status: 'accepted', ...scoped },
      }),
      this.formalizations.count({
        where: [
          { reviewedBy: { id: institutionId }, status: 'submitted', ...scoped },
          { reviewedBy: { id: institutionId }, status: 'in_review', ...scoped },
        ],
      }),
      this.formalizations.count({
        where: { reviewedBy: { id: institutionId }, status: 'approved', ...scoped },
      }),
    ]);

    const pendingFormalizations = pendingApps + pendingForm;
    const approvedFormalizations = approvedApps + approvedForm;
    const womenPercentage = totalArtisans > 0 ? Math.round((womenArtisans / totalArtisans) * 100) : 0;
    const cooperativePercentage = totalArtisans > 0 ? Math.round((cooperativeArtisans / totalArtisans) * 100) : 0;

    return {
      stats: {
        artisans: totalArtisans,
        institutions: 1,
        listings: 0,
        orders: 0,
        pendingFormalizations,
        approvedFormalizations,
        resources,
        programs,
        womenArtisans,
        womenPercentage,
        cooperativeArtisans,
        cooperativePercentage,
      },
    };
  }

  async impact(institutionId: string, filters: InstitutionGeography = {}, periodValue?: string) {
    const period = parseInstitutionPeriod(periodValue);
    const query = this.artisanQuery(filters);
    const artisanRows = await query.clone().select('u.id', 'id').distinct(true).getRawMany<{ id: string }>();
    const artisanIds = artisanRows.map((row) => row.id);
    const hasFilters = Object.keys(validateGeography(filters)).length > 0;
    const scoped = hasFilters ? { artisan: { id: In(artisanIds) } } : null;
    const [applications, formalizations, programs, impactedUsers] = await Promise.all([
      this.applications.find({
        where: { program: { institutionId } },
        relations: { artisan: true, program: true },
      }),
      this.formalizations.find({
        where: { reviewedBy: { id: institutionId } },
        relations: { artisan: true },
      }),
      this.programs.find({
        where: { institutionId },
        relations: { institution: true },
      }),
      artisanIds.length
        ? this.users.find({ where: { id: In(artisanIds) } })
        : Promise.resolve([]),
    ]);

    const scopedApplications = scoped
      ? applications.filter((application) => artisanIds.includes(application.artisanId))
      : applications;
    const scopedFormalizations = scoped
      ? formalizations.filter((record) => artisanIds.includes(record.artisan.id))
      : formalizations;
    const acceptedApplications = scopedApplications.filter((application) => application.status === 'accepted');
    const beneficiaries = new Set(acceptedApplications.map((application) => application.artisanId));
    const accompanied = new Set([
      ...acceptedApplications.map((application) => application.artisanId),
      ...scopedFormalizations.map((record) => record.artisan.id),
    ]);
    const completedPrograms = programs.filter((program) => program.status === 'closed');
    const successRate = scopedApplications.length
      ? Math.round((acceptedApplications.length / scopedApplications.length) * 100)
      : 0;
    const averageProgress = scopedFormalizations.length
      ? Math.round(scopedFormalizations.reduce((sum, record) => sum + record.progress, 0) / scopedFormalizations.length)
      : 0;

    const buckets = institutionPeriodBuckets(period);
    const history = buckets.map((bucket) => {
      const inPeriod = (date: Date) => date >= bucket.start && date <= bucket.end;
      const periodApplications = scopedApplications.filter((application) => inPeriod(application.createdAt));
      const periodAccepted = periodApplications.filter((application) => application.status === 'accepted');
      const periodFormalizations = scopedFormalizations.filter((record) => inPeriod(record.createdAt));
      const periodCompletedPrograms = completedPrograms.filter((program) =>
        program.endDate ? inPeriod(new Date(`${program.endDate}T23:59:59`)) : inPeriod(program.createdAt));
      return {
        period: bucket.key,
        label: bucket.label,
        artisans: impactedUsers.filter((user) => user.createdAt <= bucket.end).length,
        applications: periodApplications.length,
        acceptedApplications: periodAccepted.length,
        formalizations: periodFormalizations.length,
        completedPrograms: periodCompletedPrograms.length,
      };
    });

    return {
      period,
      stats: {
        beneficiariesUnique: beneficiaries.size,
        artisansAccompanied: accompanied.size,
        programsCompleted: completedPrograms.length,
        acceptedApplications: acceptedApplications.length,
        successRate,
        averageProgress,
        pendingApplications: scopedApplications.filter((application) => application.status === 'submitted' || application.status === 'in_review').length,
        rejectedApplications: scopedApplications.filter((application) => application.status === 'rejected').length,
        activePrograms: programs.filter((program) => program.status === 'active').length,
      },
      history,
    };
  }

  async comparison(institutionId: string, zones: string[]) {
    const uniqueZones = [...new Set(zones.map((zone) => zone.trim()).filter(Boolean))].slice(0, 10);
    const results = await Promise.all(uniqueZones.map(async (city) => {
      const filters = validateGeography({ city });
      const [dashboard, impact] = await Promise.all([
        this.dashboard(institutionId, filters),
        this.impact(institutionId, filters, 'month'),
      ]);
      return { city, stats: dashboard.stats, impact: impact.stats };
    }));
    return { zones: results };
  }

  async excelReport(institutionId: string, filters: InstitutionGeography = {}) {
    const [dashboard, impact, artisans] = await Promise.all([
      this.dashboard(institutionId, filters),
      this.impact(institutionId, filters, 'month'),
      this.listArtisans(filters),
    ]);
    const rows = [
      ['Indicateur', 'Valeur'],
      ['Artisans suivis', dashboard.stats.artisans],
      ['Bénéficiaires uniques', impact.stats.beneficiariesUnique],
      ['Artisans accompagnés', impact.stats.artisansAccompanied],
      ['Programmes réalisés', impact.stats.programsCompleted],
      ['Candidatures acceptées', impact.stats.acceptedApplications],
      ['Taux de réussite (%)', impact.stats.successRate],
      ['Progression moyenne (%)', impact.stats.averageProgress],
      [],
      ['Période', 'Artisans', 'Candidatures', 'Acceptées', 'Formalisation', 'Programmes réalisés'],
      ...impact.history.map((row) => [
        row.label,
        row.artisans,
        row.applications,
        row.acceptedApplications,
        row.formalizations,
        row.completedPrograms,
      ]),
      [],
      ['Artisan', 'Ville', 'Arrondissement', 'Quartier'],
      ...artisans.map((artisan) => [
        artisan.name,
        artisan.shops?.length ? artisan.shops.map((shop) => shop.city ?? '').join(' ; ') : artisan.city ?? '',
        artisan.shops?.length ? artisan.shops.map((shop) => shop.district ?? '').join(' ; ') : artisan.district ?? '',
        artisan.shops?.length ? artisan.shops.map((shop) => shop.neighborhood ?? '').join(' ; ') : artisan.neighborhood ?? '',
      ]),
    ];
    const escapeXml = (value: unknown) => String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const worksheet = rows.map((row) =>
      `<Row>${row.map((value) => `<Cell><Data ss:Type="${typeof value === 'number' ? 'Number' : 'String'}">${escapeXml(value)}</Data></Cell>`).join('')}</Row>`,
    ).join('');
    return Buffer.from(
      `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Rapport institution"><Table>${worksheet}</Table></Worksheet>
</Workbook>`,
      'utf8',
    );
  }

  async listArtisans(filters: InstitutionGeography = {}) {
    return this.artisanQuery(filters)
      .select(['u.id', 'u.name', 'u.email', 'u.location', 'u.verifiedEmail', 'u.city', 'u.district', 'u.neighborhood'])
      .addSelect(['s.id', 's.city', 's.district', 's.neighborhood'])
      .orderBy('u.createdAt', 'DESC').getMany();
  }

  async listFormalizations(institutionId?: string) {
    const records = institutionId
      ? await this.formalizations.find({
        where: [
          { reviewedBy: { id: institutionId } },
          { status: 'submitted' },
        ],
        relations: { artisan: true, reviewedBy: true },
        order: { updatedAt: 'DESC' },
      })
      : await this.formalizations.find({ relations: { artisan: true, reviewedBy: true }, order: { updatedAt: 'DESC' } });
    const artisanIds = [...new Set(records.map((record) => record.artisan?.id).filter((id): id is string => Boolean(id)))];
    if (!artisanIds.length) return records;
    const [shops, services] = await Promise.all([
      this.shops.find({ where: { sellerId: In(artisanIds) }, order: { createdAt: 'DESC' } }),
      this.services.find({ where: artisanIds.map((id) => ({ artisan: { id } })), relations: { artisan: true }, order: { updatedAt: 'DESC' } }),
    ]);
    return records.map((record) => {
      const artisanId = record.artisan?.id;
      return {
        ...record,
        artisanProfile: {
          ...record.artisan,
          shops: shops.filter((shop) => shop.sellerId === artisanId),
          services: services.filter((service) => service.artisan?.id === artisanId),
        },
      };
    });
  }

  async reviewFormalization(institutionId: string, id: string, status: FormalizationStatus, notes?: string) {
    const record = await this.formalizations.findOne({ where: { id }, relations: { artisan: true, reviewedBy: true } });
    if (!record) throw new NotFoundException('Dossier introuvable');
    if (status === 'draft') throw new ForbiddenException('Statut invalide pour une revue institutionnelle');
    Object.assign(record, { status, institutionNotes: notes ?? record.institutionNotes, reviewedBy: { id: institutionId } as User, progress: status === 'approved' ? 100 : Math.max(record.progress, 75) });
    return this.formalizations.save(record);
  }

  async csvReport(institutionId: string, input: InstitutionGeography = {}) {
    const filters = validateGeography(input);
    const artisans = await this.listArtisans(filters);
    const artisanIds = Object.keys(filters).length ? artisans.map((artisan) => artisan.id) : null;
    const [stats, records] = await Promise.all([
      this.dashboard(institutionId, filters),
      this.formalizations.find({
        where: { reviewedBy: { id: institutionId }, ...(artisanIds ? { artisan: { id: In(artisanIds) } } : {}) },
        relations: { artisan: true },
      }),
    ]);
    const rows = [
      ['indicateur', 'valeur'],
      ['ville', filters.city ?? 'Toutes'],
      ['arrondissement', filters.district ?? 'Tous'],
      ['quartier', filters.neighborhood ?? 'Tous'],
      ['artisans_suivis', stats.stats.artisans],
      ['femmes_artisanes_suivies', stats.stats.womenArtisans],
      ['taux_entrepreneuriat_feminin', `${stats.stats.womenPercentage}%`],
      ['cooperatives_suivies', stats.stats.cooperativeArtisans],
      ['taux_cooperatives', `${stats.stats.cooperativePercentage}%`],
      ['ressources_publiees', stats.stats.resources],
      ['programmes_actifs', stats.stats.programs],
      ['dossiers_en_attente', stats.stats.pendingFormalizations],
      ['dossiers_approuves', stats.stats.approvedFormalizations],
      [],
      ['artisan', 'ville', 'arrondissement', 'quartier'],
      ...artisans.map((artisan) => [
        artisan.name,
        artisan.shops?.length ? artisan.shops.map((shop) => shop.city ?? '').join(' ; ') : artisan.city ?? '',
        artisan.shops?.length ? artisan.shops.map((shop) => shop.district ?? '').join(' ; ') : artisan.district ?? '',
        artisan.shops?.length ? artisan.shops.map((shop) => shop.neighborhood ?? '').join(' ; ') : artisan.neighborhood ?? '',
      ]),
      [],
      ['artisan', 'profil_genre_ou_coop', 'entreprise', 'statut', 'progression'],
      ...records.map((record) => [
        record.artisan?.name ?? '',
        record.artisan?.gender ?? 'non renseigné',
        record.businessName,
        record.status,
        record.progress,
      ]),
    ];
    return rows.map((row) => row.map((value) => {
      const text = String(value ?? '');
      return `"${(/^[\s]*[=+@\-\t\r]/.test(text) ? "'" : '') + text.replaceAll('"', '""')}"`;
    }).join(',')).join('\n');
  }
}