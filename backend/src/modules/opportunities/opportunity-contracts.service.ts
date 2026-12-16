import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyOpportunityFollowUp } from '../../entities/company-opportunity-follow-up.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { OpportunityContract } from '../../entities/opportunity-contract.entity.js';
import { Opportunity, OpportunityGroup } from '../../entities/opportunity.entity.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { OpportunityCommission, OpportunityCommissionAllocation } from '../../entities/opportunity-commission.entity.js';
import { User } from '../../entities/user.entity.js';
import { requiredText } from './opportunity-policy.js';

function amountToCents(amount: string): bigint {
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}

function centsToAmount(cents: bigint): string {
  const whole = cents / 100n;
  const fraction = (cents % 100n).toString().padStart(2, '0');
  return `${whole}.${fraction}`;
}

export function calculateCommissionAmount(amountExcludingTax: string, basisPoints: number): string {
  const amountCents = amountToCents(amountExcludingTax);
  return centsToAmount((amountCents * BigInt(basisPoints) + 5000n) / 10000n);
}

@Injectable()
export class OpportunityContractsService {
  constructor(private readonly db: DataSource, private readonly config: ConfigService) {}

  private assertEnabled() {
    if (this.config.get('OPPORTUNITY_DISCLOSURE_ENFORCED', 'false') !== 'true') {
      throw new ForbiddenException('Le suivi des contrats n’est pas disponible');
    }
  }

  async listAdmin(prospectId: string, agreementId: string) {
    const agreement = await this.db.getRepository(CompanyAgreement).findOneBy({ id: agreementId, prospectId });
    if (!agreement) throw new NotFoundException('Accord introuvable');
    return this.db.getRepository(OpportunityContract).createQueryBuilder('contract')
      .innerJoin(CompanyOpportunityFollowUp, 'followUp', 'followUp.id = contract.followUpId AND followUp.prospectId = :prospectId', { prospectId })
      .innerJoin(Opportunity, 'notice', 'notice.id = followUp.opportunityId')
      .innerJoin(User, 'artisan', 'artisan.id = contract.artisanId')
      .leftJoin(OpportunityGroup, 'grouping', 'grouping.id = contract.groupId')
      .leftJoin(OpportunityContract, 'successor', 'successor.replacesContractId = contract.id')
      .where('contract.agreementId = :agreementId', { agreementId })
      .select('contract')
      .addSelect('notice.title', 'noticeTitle')
      .addSelect('artisan.name', 'artisanName')
      .addSelect('grouping.name', 'groupName')
      .addSelect('successor.id', 'replacedById')
      .orderBy('contract.createdAt', 'DESC')
      .getRawAndEntities()
      .then(({ entities, raw }) => entities.map((item, index) => ({
        ...item, noticeTitle: raw[index].noticeTitle as string,
        artisanName: raw[index].artisanName as string | null, groupName: raw[index].groupName as string | null, replacedById: raw[index].replacedById as string | null,
      })));
  }

  async groups(prospectId: string, followUpId: string) {
    const followUp = await this.db.getRepository(CompanyOpportunityFollowUp).findOneBy({ id: followUpId, prospectId });
    if (!followUp) throw new NotFoundException('Suivi introuvable');
    return this.db.getRepository(OpportunityGroup).find({
      where: { opportunityId: followUp.opportunityId }, select: { id: true, name: true, ownerId: true },
      order: { name: 'ASC' },
    });
  }

  async findDuplicates(prospectId: string, input: Record<string, unknown>) {
    const reference = requiredText(input.reference, 'Référence', 200);
    if (!await this.db.getRepository(CompanyProspect).existsBy({ id: prospectId })) throw new NotFoundException('Prospect introuvable');
    const rows = await this.db.getRepository(OpportunityContract).createQueryBuilder('contract')
      .innerJoin(CompanyOpportunityFollowUp, 'followUp', 'followUp.id = contract.followUpId')
      .innerJoin(Opportunity, 'notice', 'notice.id = followUp.opportunityId')
      .innerJoin(CompanyAgreement, 'agreement', 'agreement.id = contract.agreementId')
      .innerJoin(User, 'artisan', 'artisan.id = contract.artisanId')
      .leftJoin(OpportunityGroup, 'grouping', 'grouping.id = contract.groupId')
      .leftJoin(OpportunityContract, 'successor', 'successor.replacesContractId = contract.id')
      .where('followUp.prospectId = :prospectId', { prospectId })
      .andWhere('lower(trim(contract.reference)) = lower(trim(:reference))', { reference })
      .select('contract.id', 'id')
      .addSelect('contract.reference', 'reference')
      .addSelect('contract.status', 'status')
      .addSelect('contract.invalidatedAt', 'invalidatedAt')
      .addSelect('successor.id', 'replacedById')
      .addSelect('contract.createdAt', 'createdAt')
      .addSelect('notice.title', 'noticeTitle')
      .addSelect('agreement.agreementReference', 'agreementReference')
      .addSelect('artisan.name', 'artisanName')
      .addSelect('grouping.name', 'groupName')
      .orderBy('contract.createdAt', 'DESC')
      .addOrderBy('contract.id', 'DESC')
      .limit(21)
      .getRawMany<{
        id: string; reference: string; status: 'pending' | 'validated' | 'rejected'; invalidatedAt: Date | null; replacedById: string | null; createdAt: Date;
        noticeTitle: string; agreementReference: string; artisanName: string | null; groupName: string | null;
      }>();
    return { items: rows.slice(0, 20), truncated: rows.length > 20 };
  }

  async create(prospectId: string, agreementId: string, adminId: string, input: Record<string, unknown>) {
    const followUpId = input?.followUpId;
    const artisanId = input?.artisanId;
    const groupId = input?.groupId === undefined ? null : input.groupId;
    const replacesContractId = input?.replacesContractId === undefined ? null : input.replacesContractId;
    if (typeof followUpId !== 'string' || !isUUID(followUpId) || typeof artisanId !== 'string' || !isUUID(artisanId) ||
      (groupId !== null && (typeof groupId !== 'string' || !isUUID(groupId))) ||
      (replacesContractId !== null && (typeof replacesContractId !== 'string' || !isUUID(replacesContractId)))) throw new BadRequestException('Parties ou suivi invalides');
    const reference = requiredText(input.reference, 'Référence', 200);
    const amount = input.amountExcludingTax;
    if (typeof amount !== 'string' || !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(amount) || !/[1-9]/.test(amount)) {
      throw new BadRequestException('Montant HT invalide');
    }
    const currency = input.currency;
    if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !Intl.supportedValuesOf('currency').includes(currency)) throw new BadRequestException('Devise invalide');
    try {
      return await this.db.transaction(async (manager) => {
        const agreement = await manager.findOne(CompanyAgreement, { where: { id: agreementId, prospectId, revokedAt: IsNull() }, lock: { mode: 'pessimistic_read' } });
        const followUp = await manager.findOne(CompanyOpportunityFollowUp, { where: { id: followUpId, prospectId }, lock: { mode: 'pessimistic_read' } });
        if (!agreement || !followUp) throw new BadRequestException('Accord actif et suivi de cette entreprise requis');
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`contract-reference:${followUpId}`]);
        if (replacesContractId) {
          const previous = await manager.findOne(OpportunityContract, { where: { id: replacesContractId }, lock: { mode: 'pessimistic_write' } });
          const previousFollowUp = previous && await manager.findOneBy(CompanyOpportunityFollowUp, { id: previous.followUpId, prospectId });
          if (!previous || !previousFollowUp) throw new BadRequestException('Dossier à remplacer introuvable pour cette entreprise');
          if (previous.status !== 'rejected' && !previous.invalidatedAt) throw new ConflictException('Seul un dossier refusé ou dont la validation est annulée peut être remplacé');
          if (await manager.existsBy(OpportunityContract, { replacesContractId })) throw new ConflictException('Ce dossier possède déjà un remplacement');
        } else {
          const invalidated = await manager.getRepository(OpportunityContract).createQueryBuilder('previous')
            .where('previous.followUpId = :followUpId AND previous.invalidatedAt IS NOT NULL', { followUpId })
            .andWhere('lower(trim(previous.reference)) = lower(trim(:reference))', { reference })
            .getExists();
          if (invalidated) throw new ConflictException('Sélectionnez le dossier annulé à remplacer');
        }
        const notice = await manager.findOne(Opportunity, { where: { id: followUp.opportunityId, status: 'published' }, select: { id: true, deadline: true }, lock: { mode: 'pessimistic_read' } });
        const prospect = await manager.findOne(CompanyProspect, { where: { id: prospectId, status: 'verified' }, lock: { mode: 'pessimistic_read' } });
        const artisan = await manager.findOne(User, { where: { id: artisanId, role: 'artisan', isActive: true }, select: { id: true }, lock: { mode: 'pessimistic_read' } });
        const disclosure = await manager.findOne(OpportunityDisclosure, {
          where: { agreementId, opportunityId: followUp.opportunityId, recipientId: artisanId, companyAccountLinkId: IsNull(), revokedAt: IsNull() },
          lock: { mode: 'pessimistic_read' },
        });
        if (!notice?.deadline || !prospect || !artisan || !disclosure) throw new BadRequestException('Avis publié et artisan individuellement autorisé requis');
        if (groupId) {
          const group = await manager.findOne(OpportunityGroup, { where: { id: groupId, opportunityId: followUp.opportunityId, ownerId: artisanId }, select: { id: true }, lock: { mode: 'pessimistic_read' } });
          if (!group) throw new BadRequestException('Le groupement doit appartenir à cet avis et à cet artisan');
        }
        return manager.save(OpportunityContract, { followUpId, agreementId, artisanId, groupId, reference, amountExcludingTax: amount, currency, createdById: adminId, replacesContractId });
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' && 'constraint' in error && error.constraint === 'IDX_opportunity_contracts_active_reference') {
        throw new ConflictException('Un dossier actif utilise déjà cette référence pour cet avis');
      }
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' && 'constraint' in error && error.constraint === 'IDX_opportunity_contracts_replacement') {
        throw new ConflictException('Ce dossier possède déjà un remplacement');
      }
      throw error;
    }
  }

  private async assertParty(manager: EntityManager, contract: OpportunityContract, userId: string) {
    const user = await manager.findOne(User, { where: { id: userId, isActive: true }, select: { id: true, role: true, verifiedEmail: true, verifiedPhone: true }, lock: { mode: 'pessimistic_read' } });
    const followUp = await manager.findOne(CompanyOpportunityFollowUp, { where: { id: contract.followUpId }, lock: { mode: 'pessimistic_read' } });
    if (!user || !followUp) throw new ForbiddenException('Accès au contrat non autorisé');
    const prospect = await manager.findOne(CompanyProspect, { where: { id: followUp.prospectId, status: 'verified' }, lock: { mode: 'pessimistic_read' } });
    const agreement = await manager.findOne(CompanyAgreement, { where: { id: contract.agreementId, prospectId: followUp.prospectId, revokedAt: IsNull() }, lock: { mode: 'pessimistic_read' } });
    const notice = await manager.findOne(Opportunity, { where: { id: followUp.opportunityId, status: 'published' }, select: { id: true, deadline: true }, lock: { mode: 'pessimistic_read' } });
    if (!prospect || !agreement || !notice?.deadline) throw new ForbiddenException('Accès au contrat non autorisé');
    let linkId: string | null = null;
    if (user.role === 'company' && (user.verifiedEmail || user.verifiedPhone)) {
      const link = await manager.findOne(CompanyAccountLink, { where: { prospectId: followUp.prospectId, userId, revokedAt: IsNull() }, lock: { mode: 'pessimistic_read' } });
      if (!link) throw new ForbiddenException('Accès au contrat non autorisé');
      linkId = link.id;
    } else if (user.role !== 'artisan' || userId !== contract.artisanId) {
      throw new ForbiddenException('Accès au contrat non autorisé');
    }
    const disclosure = await manager.findOne(OpportunityDisclosure, {
      where: { agreementId: contract.agreementId, opportunityId: followUp.opportunityId, recipientId: userId, companyAccountLinkId: linkId === null ? IsNull() : linkId, revokedAt: IsNull() },
      lock: { mode: 'pessimistic_read' },
    });
    if (!disclosure) throw new ForbiddenException('Accès au contrat non autorisé');
    if (contract.groupId) {
      const group = await manager.findOne(OpportunityGroup, { where: { id: contract.groupId, opportunityId: followUp.opportunityId, ownerId: contract.artisanId }, select: { id: true }, lock: { mode: 'pessimistic_read' } });
      if (!group) throw new ForbiddenException('Accès au contrat non autorisé');
    }
    return user.role === 'company' ? 'company' : 'artisan';
  }

  async listMine(userId: string) {
    this.assertEnabled();
    const rows = await this.db.getRepository(OpportunityContract).createQueryBuilder('contract')
      .innerJoin(CompanyOpportunityFollowUp, 'followUp', 'followUp.id = contract.followUpId')
      .innerJoin(CompanyProspect, 'prospect', "prospect.id = followUp.prospectId AND prospect.status = 'verified'")
      .innerJoin(CompanyAgreement, 'agreement', 'agreement.id = contract.agreementId AND agreement.prospectId = prospect.id AND agreement.revokedAt IS NULL')
      .innerJoin(Opportunity, 'notice', "notice.id = followUp.opportunityId AND notice.status = 'published' AND notice.deadline IS NOT NULL")
      .innerJoin(User, 'recipient', 'recipient.id = :userId AND recipient.isActive = true', { userId })
      .innerJoin(User, 'artisan', 'artisan.id = contract.artisanId')
      .leftJoin(CompanyAccountLink, 'link', 'link.prospectId = prospect.id AND link.userId = recipient.id AND link.revokedAt IS NULL')
      .innerJoin(OpportunityDisclosure, 'disclosure', 'disclosure.agreementId = agreement.id AND disclosure.opportunityId = notice.id AND disclosure.recipientId = recipient.id AND disclosure.revokedAt IS NULL')
      .leftJoin(OpportunityGroup, 'grouping', 'grouping.id = contract.groupId AND grouping.ownerId = contract.artisanId AND grouping.opportunityId = notice.id')
      .where("((recipient.role = 'artisan' AND contract.artisanId = recipient.id AND disclosure.companyAccountLinkId IS NULL) OR (recipient.role = 'company' AND link.id = disclosure.companyAccountLinkId AND (recipient.verifiedEmail = true OR recipient.verifiedPhone = true)))")
      .andWhere('(contract.groupId IS NULL OR grouping.id IS NOT NULL)')
      .select('contract')
      .addSelect('prospect.name', 'companyName')
      .addSelect('notice.title', 'noticeTitle')
      .addSelect('grouping.name', 'groupName')
      .addSelect('artisan.name', 'artisanName')
      .orderBy('contract.createdAt', 'DESC')
      .getRawAndEntities();
    return rows.entities.map((item, index) => ({
      id: item.id, reference: item.reference, amountExcludingTax: item.amountExcludingTax, currency: item.currency,
      status: item.status, invalidatedAt: item.invalidatedAt, companyConfirmedAt: item.companyConfirmedAt, artisanConfirmedAt: item.artisanConfirmedAt,
      companyName: rows.raw[index].companyName as string, noticeTitle: rows.raw[index].noticeTitle as string,
      groupName: rows.raw[index].groupName as string | null,
      artisanName: rows.raw[index].artisanName as string | null,
    }));
  }

  async confirm(contractId: string, userId: string, input: Record<string, unknown>) {
    this.assertEnabled();
    if (input?.confirmed !== true) throw new BadRequestException('Confirmez la signature du contrat hors plateforme');
    return this.db.transaction(async (manager) => {
      const contract = await manager.findOne(OpportunityContract, { where: { id: contractId }, lock: { mode: 'pessimistic_write' } });
      if (!contract) throw new ForbiddenException('Accès au contrat non autorisé');
      const party = await this.assertParty(manager, contract, userId);
      if (contract.status !== 'pending') throw new ConflictException('Ce dossier n’attend plus de confirmation');
      if (party === 'company') {
        if (contract.companyConfirmedAt) throw new ConflictException('La signature de l’entreprise est déjà confirmée');
        contract.companyConfirmedById = userId;
        contract.companyConfirmedAt = new Date();
      } else {
        if (contract.artisanConfirmedAt) throw new ConflictException('La signature de l’artisan est déjà confirmée');
        contract.artisanConfirmedAt = new Date();
      }
      await manager.save(contract);
      return { id: contract.id };
    });
  }

  async review(prospectId: string, agreementId: string, contractId: string, adminId: string, input: Record<string, unknown>) {
    const decision = input?.decision;
    if (decision !== 'validate' && decision !== 'reject') throw new BadRequestException('Décision invalide');
    const reason = decision === 'reject' ? requiredText(input.reason, 'Motif de refus', 1000) : null;
    if (decision === 'validate' && input.confirmed !== true) throw new BadRequestException('La vérification administrative est requise');
    return this.db.transaction(async (manager) => {
      const agreement = await manager.findOneBy(CompanyAgreement, { id: agreementId, prospectId });
      const contract = await manager.findOne(OpportunityContract, { where: { id: contractId, agreementId }, lock: { mode: 'pessimistic_write' } });
      const followUp = contract && await manager.findOneBy(CompanyOpportunityFollowUp, { id: contract.followUpId, prospectId });
      if (!agreement || !contract || !followUp) throw new NotFoundException('Dossier introuvable');
      if (contract.status !== 'pending') throw new ConflictException('Ce dossier a déjà été examiné');
      if (decision === 'validate' && (!contract.companyConfirmedAt || !contract.artisanConfirmedAt)) throw new BadRequestException('Les deux confirmations sont requises');
      if (adminId === contract.companyConfirmedById || adminId === contract.artisanId) throw new ForbiddenException('La validation doit être indépendante');
      contract.status = decision === 'validate' ? 'validated' : 'rejected';
      contract.reviewedById = adminId;
      contract.reviewedAt = new Date();
      contract.reviewReason = reason;
      await manager.save(contract);
      if (decision === 'validate') {
        const existing = await manager.findOneBy(OpportunityCommission, { contractId });
        if (existing) throw new ConflictException('Une commission existe déjà pour ce contrat');
        await manager.save(OpportunityCommission, {
          contractId,
          currency: contract.currency,
          contractAmountExcludingTax: contract.amountExcludingTax,
          basisPoints: agreement.commissionBasisPoints,
          totalAmount: calculateCommissionAmount(contract.amountExcludingTax, agreement.commissionBasisPoints),
          allocations: [],
          status: 'calculated',
          paidAmount: '0.00',
          calculatedById: adminId,
        });
      }
      return { id: contract.id };
    });
  }

  async invalidate(prospectId: string, agreementId: string, contractId: string, adminId: string, input: Record<string, unknown>) {
    const reason = requiredText(input?.reason, 'Motif d’annulation', 1000);
    if (input.confirmed !== true) throw new BadRequestException('Confirmez l’annulation de la validation administrative');
    return this.db.transaction(async (manager) => {
      const initial = await manager.findOneBy(OpportunityContract, { id: contractId, agreementId });
      const followUp = initial && await manager.findOneBy(CompanyOpportunityFollowUp, { id: initial.followUpId, prospectId });
      if (!initial || !followUp) throw new NotFoundException('Dossier introuvable');
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`contract-reference:${followUp.id}`]);
      const contract = await manager.findOne(OpportunityContract, { where: { id: contractId, agreementId }, lock: { mode: 'pessimistic_write' } });
      if (!contract) throw new NotFoundException('Dossier introuvable');
      if (contract.status !== 'validated' || contract.invalidatedAt) throw new ConflictException('Seule une validation active peut être annulée');
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (commission?.status === 'paid') throw new ConflictException('Le contrat ne peut pas être annulé : la commission est déjà payée');
      if (commission && commission.status !== 'cancelled') {
        commission.status = 'cancelled';
        commission.correctedById = adminId;
        commission.correctedAt = new Date();
        commission.correctionReason = reason;
        await manager.save(commission);
      }
      contract.invalidatedAt = new Date();
      contract.invalidatedById = adminId;
      contract.invalidationReason = reason;
      await manager.save(contract);
      return { id: contract.id };
    });
  }

  async getCommissionAdmin(contractId: string) {
    return this.db.getRepository(OpportunityCommission).findOneBy({ contractId });
  }

  async getCommission(contractId: string, userId: string) {
    await this.db.transaction(async (manager) => {
      const contract = await manager.findOne(OpportunityContract, { where: { id: contractId } });
      if (!contract) throw new ForbiddenException('Accès à la commission non autorisé');
      await this.assertParty(manager, contract, userId);
    });
    return this.db.getRepository(OpportunityCommission).findOneBy({ contractId });
  }

  async validateCommission(contractId: string, adminId: string, input: Record<string, unknown>) {
    if (input.confirmed !== true) throw new BadRequestException('La validation de la commission est requise');
    if (!Array.isArray(input.allocations)) throw new BadRequestException('Répartition de commission invalide');
    return this.db.transaction(async (manager) => {
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (!commission) throw new NotFoundException('Commission introuvable');
      if (commission.status !== 'calculated') throw new ConflictException('Cette commission n’attend plus de validation');

      const allocations: OpportunityCommissionAllocation[] = [];
      let allocatedCents = 0n;
      const totalCents = amountToCents(commission.totalAmount);
      const allocationInput = input.allocations as unknown[];
      for (const raw of allocationInput) {
        if (!raw || typeof raw !== 'object') throw new BadRequestException('Répartition de commission invalide');
        const item = raw as Record<string, unknown>;
        if (!['company', 'artisan', 'platform', 'other'].includes(String(item.party))) throw new BadRequestException('Partie de répartition invalide');
        if (typeof item.amount !== 'string' || !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(item.amount) || /[1-9]/.test(item.amount) === false) {
          throw new BadRequestException('Montant de répartition invalide');
        }
        if (item.recipientId !== null && (typeof item.recipientId !== 'string' || !isUUID(item.recipientId))) {
          throw new BadRequestException('Bénéficiaire de répartition invalide');
        }
        const amountCents = amountToCents(item.amount);
        allocatedCents += amountCents;
        if (allocatedCents > totalCents) throw new BadRequestException('La répartition dépasse la commission totale');
        allocations.push({
          party: item.party as OpportunityCommissionAllocation['party'],
          recipientId: item.recipientId === null ? null : item.recipientId as string,
          amount: item.amount,
        });
      }
      if (allocatedCents !== totalCents) throw new BadRequestException('La répartition doit couvrir exactement la commission totale');

      commission.allocations = allocations;
      commission.status = 'validated';
      commission.validatedById = adminId;
      commission.validatedAt = new Date();
      await manager.save(commission);
      return commission;
    });
  }

  async payCommission(contractId: string, adminId: string, input: Record<string, unknown>) {
    const paymentReference = requiredText(input.paymentReference, 'Référence de paiement', 200);
    if (typeof input.amount !== 'string' || !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(input.amount) || !/[1-9]/.test(input.amount)) {
      throw new BadRequestException('Montant payé invalide');
    }
    const paidAmount = input.amount;
    return this.db.transaction(async (manager) => {
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (!commission) throw new NotFoundException('Commission introuvable');
      if (commission.status !== 'validated') throw new ConflictException('Seule une commission validée peut être payée');
      const paidCents = amountToCents(paidAmount);
      const totalCents = amountToCents(commission.totalAmount);
      if (paidCents !== totalCents) throw new BadRequestException('Le paiement doit couvrir exactement la commission validée');
      if (commission.paidAt) throw new ConflictException('Cette commission est déjà payée');
      commission.status = 'paid';
      commission.paidAmount = paidAmount;
      commission.paymentReference = paymentReference;
      commission.paidAt = new Date();
      commission.correctedById = adminId;
      commission.correctedAt = new Date();
      commission.correctionReason = 'Paiement enregistré';
      await manager.save(commission);
      return commission;
    });
  }

  async correctCommission(contractId: string, adminId: string, input: Record<string, unknown>) {
    const reason = requiredText(input.reason, 'Motif de correction', 1000);
    if (typeof input.totalAmount !== 'string' || !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(input.totalAmount)) {
      throw new BadRequestException('Montant corrigé invalide');
    }
    const correctedAmount = input.totalAmount;
    return this.db.transaction(async (manager) => {
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (!commission) throw new NotFoundException('Commission introuvable');
      if (commission.status === 'paid') throw new ConflictException('Une commission payée ne peut pas être corrigée directement');
      if (commission.status === 'cancelled') throw new ConflictException('Une commission annulée ne peut pas être corrigée');
      const correctionCents = amountToCents(correctedAmount);
      if (correctionCents < 0n) throw new BadRequestException('Montant corrigé invalide');
      commission.totalAmount = correctedAmount;
      commission.allocations = [];
      commission.status = 'calculated';
      commission.validatedById = null;
      commission.validatedAt = null;
      commission.correctedById = adminId;
      commission.correctedAt = new Date();
      commission.correctionReason = reason;
      await manager.save(commission);
      return commission;
    });
  }

  async disputeCommission(contractId: string, adminId: string, input: Record<string, unknown>) {
    const reason = requiredText(input.reason, 'Motif du litige', 1000);
    return this.db.transaction(async (manager) => {
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (!commission) throw new NotFoundException('Commission introuvable');
      if (commission.status === 'paid' || commission.status === 'cancelled') throw new ConflictException('Cette commission ne peut pas être mise en litige');
      commission.status = 'disputed';
      commission.disputeReason = reason;
      commission.correctedById = adminId;
      commission.correctedAt = new Date();
      await manager.save(commission);
      return commission;
    });
  }

  async cancelCommission(contractId: string, adminId: string, input: Record<string, unknown>) {
    const reason = requiredText(input.reason, 'Motif d’annulation', 1000);
    return this.db.transaction(async (manager) => {
      const commission = await manager.findOne(OpportunityCommission, { where: { contractId }, lock: { mode: 'pessimistic_write' } });
      if (!commission) throw new NotFoundException('Commission introuvable');
      if (commission.status === 'paid') throw new ConflictException('Une commission payée ne peut pas être annulée');
      commission.status = 'cancelled';
      commission.correctedById = adminId;
      commission.correctedAt = new Date();
      commission.correctionReason = reason;
      await manager.save(commission);
      return commission;
    });
  }
}
