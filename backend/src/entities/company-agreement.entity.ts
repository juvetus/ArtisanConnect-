import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('company_agreements')
@Index('IDX_company_agreements_active_prospect', ['prospectId'], { unique: true, where: '"revokedAt" IS NULL' })
export class CompanyAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  prospectId: string;

  @Column({ length: 200 })
  agreementReference: string;

  @Column({ length: 100 })
  termsVersion: string;

  @Column('date')
  signedOn: string;

  @Column('integer')
  commissionBasisPoints: number;

  @Column('uuid')
  verifiedById: string;

  @CreateDateColumn()
  verifiedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  revokedById: string | null;

  @Column({ type: 'text', nullable: true })
  revocationReason: string | null;
}
