import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { User } from '../../entities/user.entity.js';
import { requiredText } from './opportunity-policy.js';

@Injectable()
export class OpportunityDisclosuresService {
  constructor(
    @InjectRepository(OpportunityDisclosure) private readonly disclosures: Repository<OpportunityDisclosure>,
    @InjectRepository(CompanyAgreement) private readonly agreements: Repository<CompanyAgreement>,
    private readonly db: DataSource,
  ) {}

  async list(agreementId: string) {
    if (!await this.agreements.existsBy({ id: agreementId })) throw new NotFoundException('Accord introuvable');
    const disclosures = await this.disclosures.find({ where: { agreementId }, order: { createdAt: 'DESC' } });
    if (!disclosures.length) return [];
    const [recipients, notices] = await Promise.all([
      this.db.getRepository(User).find({
        where: { id: In(disclosures.map((item) => item.recipientId)) },
        select: { id: true, name: true, email: true, role: true },
      }),
      this.db.getRepository(Opportunity).find({
        where: { id: In(disclosures.map((item) => item.opportunityId)) },
        select: { id: true, title: true },
      }),
    ]);
    const usersById = new Map(recipients.map((item) => [item.id, item]));
    const noticesById = new Map(notices.map((item) => [item.id, item]));
    return disclosures.map((item) => {
      const recipient = usersById.get(item.recipientId);
      const notice = noticesById.get(item.opportunityId);
      if (!recipient || !notice) throw new Error('Données de dévoilement incohérentes');
      return { ...item, recipient, notice };
    });
  }

  async searchRecipients(agreementId: string, value: unknown) {
    const agreement = await this.agreements.findOneBy({ id: agreementId });
    if (!agreement) throw new NotFoundException('Accord introuvable');
    const query = requiredText(value, 'Recherche', 100);
    if (query.length < 2) throw new BadRequestException('Saisissez au moins deux caractères');
    return this.db.getRepository(User).createQueryBuilder('user')
      .select(['user.id', 'user.name', 'user.email', 'user.role'])
      .leftJoin(CompanyAccountLink, 'accountLink', 'accountLink.userId = user.id AND accountLink.prospectId = :prospectId AND accountLink.revokedAt IS NULL', { prospectId: agreement.prospectId })
      .where('user.isActive = true')
      .andWhere('(user.role IN (:...roles) OR (user.role = :companyRole AND accountLink.id IS NOT NULL AND (user.verifiedEmail = true OR user.verifiedPhone = true)))', { roles: ['artisan', 'client'], companyRole: 'company' })
      .andWhere("(strpos(lower(coalesce(user.name, '')), lower(:query)) > 0 OR strpos(lower(user.email), lower(:query)) > 0)", { query })
      .orderBy('user.name', 'ASC')
      .take(20)
      .getMany();
  }

  async create(agreementId: string, opportunityId: string, recipientId: string, adminId: string) {
    try {
      return await this.db.transaction(async (manager) => {
        const agreement = await manager.findOne(CompanyAgreement, { where: { id: agreementId }, lock: { mode: 'pessimistic_read' } });
        if (!agreement) throw new NotFoundException('Accord introuvable');
        if (agreement.revokedAt) throw new BadRequestException('L’accord est révoqué');
        const notice = await manager.findOne(Opportunity, {
          where: { id: opportunityId }, select: { id: true, status: true, deadline: true },
        });
        if (!notice || notice.status !== 'published' || !notice.deadline || notice.deadline.getTime() <= Date.now()) {
          throw new BadRequestException('Un avis publié et non expiré est requis');
        }
        const recipient = await manager.findOne(User, {
          where: { id: recipientId }, select: { id: true, role: true, isActive: true, verifiedEmail: true, verifiedPhone: true },
        });
        if (!recipient || !recipient.isActive || !['artisan', 'client', 'company'].includes(recipient.role)) {
          throw new BadRequestException('Un destinataire actif autorisé est requis');
        }
        let companyAccountLinkId: string | null = null;
        if (recipient.role === 'company') {
          if (!recipient.verifiedEmail && !recipient.verifiedPhone) throw new BadRequestException('Le contact du compte entreprise doit être vérifié');
          const link = await manager.findOne(CompanyAccountLink, {
            where: { prospectId: agreement.prospectId, userId: recipientId, revokedAt: IsNull() },
            lock: { mode: 'pessimistic_read' },
          });
          if (!link) throw new BadRequestException('Le compte entreprise doit être rattaché à cet accord');
          companyAccountLinkId = link.id;
        }
        return manager.save(OpportunityDisclosure, { agreementId, opportunityId, recipientId, companyAccountLinkId, createdById: adminId });
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' &&
        'constraint' in error && error.constraint === 'IDX_opportunity_disclosures_active') {
        throw new ConflictException('Cette autorisation existe déjà pour cet accord');
      }
      throw error;
    }
  }

  async revoke(agreementId: string, disclosureId: string, adminId: string, reason: unknown) {
    const revocationReason = requiredText(reason, 'Motif de retrait', 1000);
    const result = await this.disclosures.update(
      { id: disclosureId, agreementId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedById: adminId, revocationReason },
    );
    if (!result.affected) {
      if (!await this.disclosures.existsBy({ id: disclosureId, agreementId })) throw new NotFoundException('Autorisation introuvable');
      throw new ConflictException('Cette autorisation a déjà été retirée');
    }
    return this.disclosures.findOneByOrFail({ id: disclosureId, agreementId });
  }
}
