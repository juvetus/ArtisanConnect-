import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('opportunity_contracts')
@Index('IDX_opportunity_contracts_follow_up', ['followUpId'])
export class OpportunityContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  followUpId: string;

  @Column('uuid')
  agreementId: string;

  @Column('uuid')
  artisanId: string;

  @Column({ type: 'uuid', nullable: true })
  groupId: string | null;

  @Column({ length: 200 })
  reference: string;

  @Column('numeric', { precision: 18, scale: 2 })
  amountExcludingTax: string;

  @Column({ length: 3 })
  currency: string;

  @Column({ default: 'pending' })
  status: 'pending' | 'validated' | 'rejected';

  @Column('uuid')
  createdById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'uuid', nullable: true })
  companyConfirmedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  companyConfirmedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  artisanConfirmedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  reviewReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  invalidatedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  invalidatedById: string | null;

  @Column({ type: 'text', nullable: true })
  invalidationReason: string | null;

  @Column({ type: 'uuid', nullable: true })
  replacesContractId: string | null;
}
