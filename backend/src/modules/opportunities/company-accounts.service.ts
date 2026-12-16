import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { User } from '../../entities/user.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { requiredText } from './opportunity-policy.js';

@Injectable()
export class CompanyAccountsService {
  constructor(
    @InjectRepository(CompanyAccountLink) private readonly links: Repository<CompanyAccountLink>,
    @InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>,
    private readonly db: DataSource,
  ) {}

  async myCompanies(userId: string) {
    const user = await this.db.getRepository(User).findOne({
      where: { id: userId },
      select: { id: true, role: true, isActive: true, verifiedEmail: true, verifiedPhone: true },
    });
    if (!user || user.role !== 'company' || !user.isActive || (!user.verifiedEmail && !user.verifiedPhone)) {
      throw new ForbiddenException('Un compte entreprise actif avec contact vérifié est requis');
    }
    return this.links.createQueryBuilder('link')
      .innerJoin(User, 'representative', 'representative.id = link.userId')
      .innerJoin(CompanyProspect, 'prospect', "prospect.id = link.prospectId AND prospect.status = 'verified'")
      .leftJoin(CompanyAgreement, 'agreement', 'agreement.prospectId = prospect.id AND agreement.revokedAt IS NULL')
      .select('prospect.id', 'prospectId')
      .addSelect('prospect.name', 'companyName')
      .addSelect('link.verifiedAt', 'linkedAt')
      .addSelect('agreement.id IS NOT NULL', 'hasActiveAgreement')
      .where('link.userId = :userId AND link.revokedAt IS NULL', { userId })
      .andWhere("representative.role = 'company' AND representative.isActive = true")
      .andWhere('(representative.verifiedEmail = true OR representative.verifiedPhone = true)')
      .orderBy('prospect.name', 'ASC')
      .getRawMany<{ prospectId: string; companyName: string; linkedAt: Date; hasActiveAgreement: boolean }>();
  }

  async list(prospectId: string) {
    if (!await this.prospects.existsBy({ id: prospectId })) throw new NotFoundException('Prospect introuvable');
    const links = await this.links.find({ where: { prospectId }, order: { verifiedAt: 'DESC' } });
    if (!links.length) return [];
    const users = await this.db.getRepository(User).find({
      where: { id: In(links.map((link) => link.userId)) },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    const usersById = new Map(users.map((user) => [user.id, user]));
    return links.map((link) => {
      const account = usersById.get(link.userId);
      if (!account) throw new Error('Données de rattachement incohérentes');
      return { ...link, account };
    });
  }

  async search(prospectId: string, value: unknown) {
    if (!await this.prospects.existsBy({ id: prospectId })) throw new NotFoundException('Prospect introuvable');
    const query = requiredText(value, 'Recherche', 100);
    if (query.length < 2) throw new BadRequestException('Saisissez au moins deux caractères');
    return this.db.getRepository(User).createQueryBuilder('user')
      .select(['user.id', 'user.name', 'user.email', 'user.role'])
      .where('user.isActive = true AND user.role = :role', { role: 'company' })
      .andWhere('(user.verifiedEmail = true OR user.verifiedPhone = true)')
      .andWhere("(strpos(lower(coalesce(user.name, '')), lower(:query)) > 0 OR strpos(lower(user.email), lower(:query)) > 0)", { query })
      .orderBy('user.name', 'ASC')
      .take(20)
      .getMany();
  }

  async link(prospectId: string, userId: string, adminId: string, input: Record<string, unknown>) {
    if (input.confirmed !== true) throw new BadRequestException('La vérification du représentant est requise');
    const evidenceReference = requiredText(input.evidenceReference, 'Référence de vérification', 200);
    try {
      return await this.db.transaction(async (manager) => {
        const prospect = await manager.findOne(CompanyProspect, { where: { id: prospectId }, lock: { mode: 'pessimistic_read' } });
        if (!prospect) throw new NotFoundException('Prospect introuvable');
        if (prospect.status !== 'verified') throw new BadRequestException('Le prospect doit être vérifié');
        const user = await manager.findOne(User, {
          where: { id: userId }, select: { id: true, role: true, isActive: true, verifiedEmail: true, verifiedPhone: true },
          lock: { mode: 'pessimistic_read' },
        });
        if (!user || user.role !== 'company' || !user.isActive || (!user.verifiedEmail && !user.verifiedPhone)) {
          throw new BadRequestException('Un compte entreprise actif avec contact vérifié est requis');
        }
        return manager.save(CompanyAccountLink, { prospectId, userId, evidenceReference, verifiedById: adminId });
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' &&
        'constraint' in error && error.constraint === 'IDX_company_account_links_active') {
        throw new ConflictException('Ce compte est déjà rattaché à cette entreprise');
      }
      throw error;
    }
  }

  async revoke(prospectId: string, linkId: string, adminId: string, reason: unknown) {
    const revocationReason = requiredText(reason, 'Motif de retrait', 1000);
    return this.db.transaction(async (manager) => {
      const link = await manager.findOne(CompanyAccountLink, {
        where: { id: linkId, prospectId }, lock: { mode: 'pessimistic_write' },
      });
      if (!link) throw new NotFoundException('Rattachement introuvable');
      if (link.revokedAt) throw new ConflictException('Ce rattachement a déjà été retiré');
      const revokedAt = new Date();
      await manager.update(CompanyAccountLink, { id: linkId, prospectId }, { revokedAt, revokedById: adminId, revocationReason });
      await manager.update(OpportunityDisclosure, { companyAccountLinkId: linkId, revokedAt: IsNull() }, {
        revokedAt, revokedById: adminId, revocationReason: `Rattachement retiré : ${revocationReason}`,
      });
      return manager.findOneByOrFail(CompanyAccountLink, { id: linkId, prospectId });
    });
  }
}
