import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { requiredText } from './opportunity-policy.js';

@Injectable()
export class CompanyAgreementsService {
  constructor(
    @InjectRepository(CompanyAgreement) private readonly agreements: Repository<CompanyAgreement>,
    @InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>,
  ) {}

  async list(prospectId: string) {
    if (!await this.prospects.existsBy({ id: prospectId })) throw new NotFoundException('Prospect introuvable');
    return this.agreements.find({ where: { prospectId }, order: { verifiedAt: 'DESC' } });
  }

  async create(prospectId: string, userId: string, input: Record<string, unknown>) {
    const prospect = await this.prospects.findOneBy({ id: prospectId });
    if (!prospect) throw new NotFoundException('Prospect introuvable');
    if (prospect.status !== 'verified') throw new BadRequestException('Le prospect doit être vérifié');
    if (input.confirmed !== true) throw new BadRequestException('La vérification manuelle de l’accord signé est requise');

    const signedOn = input.signedOn;
    if (typeof signedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(signedOn)) {
      throw new BadRequestException('Date de signature invalide');
    }
    const signedDate = new Date(`${signedOn}T00:00:00.000Z`);
    if (!Number.isFinite(signedDate.getTime()) || signedDate.toISOString().slice(0, 10) !== signedOn || signedOn > new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('La date de signature doit être valide et ne pas être future');
    }
    const rate = input.commissionBasisPoints;
    if (typeof rate !== 'number' || !Number.isInteger(rate) || rate < 0 || rate > 10000) {
      throw new BadRequestException('Taux de commission invalide');
    }
    const agreement = this.agreements.create({
      prospectId,
      agreementReference: requiredText(input.agreementReference, 'Référence de l’accord', 200),
      termsVersion: requiredText(input.termsVersion, 'Version des conditions', 100),
      signedOn,
      commissionBasisPoints: rate,
      verifiedById: userId,
    });
    try {
      return await this.agreements.save(agreement);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505' &&
        'constraint' in error && error.constraint === 'IDX_company_agreements_active_prospect') {
        throw new ConflictException('Un accord actif existe déjà pour ce prospect');
      }
      throw error;
    }
  }

  async revoke(prospectId: string, agreementId: string, userId: string, reason: unknown) {
    const revocationReason = requiredText(reason, 'Motif de révocation', 1000);
    const result = await this.agreements.update(
      { id: agreementId, prospectId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedById: userId, revocationReason },
    );
    if (!result.affected) {
      if (!await this.agreements.existsBy({ id: agreementId, prospectId })) throw new NotFoundException('Accord introuvable');
      throw new ConflictException('Cet accord est déjà révoqué');
    }
    return this.agreements.findOneByOrFail({ id: agreementId, prospectId });
  }
}
