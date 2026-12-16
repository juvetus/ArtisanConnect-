import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type OpportunityCommissionStatus = 'calculated' | 'validated' | 'paid' | 'cancelled' | 'disputed';

export interface OpportunityCommissionAllocation {
  party: 'company' | 'artisan' | 'platform' | 'other';
  recipientId: string | null;
  amount: string;
}

@Entity('opportunity_commissions')
export class OpportunityCommission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index('IDX_opportunity_commissions_contract', { unique: true })
  contractId: string;

  @Column({ length: 3 })
  currency: string;

  @Column('numeric', { precision: 18, scale: 2 })
  contractAmountExcludingTax: string;

  @Column('integer')
  basisPoints: number;

  @Column('numeric', { precision: 18, scale: 2 })
  totalAmount: string;

  @Column('jsonb', { default: () => "'[]'::jsonb" })
  allocations: OpportunityCommissionAllocation[];

  @Column({ type: 'varchar', default: 'calculated' })
  status: OpportunityCommissionStatus;

  @Column('numeric', { precision: 18, scale: 2, default: '0' })
  paidAmount: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  paymentReference: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column('uuid')
  calculatedById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  calculatedAt: Date;

  @Column('uuid', { nullable: true })
  validatedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  validatedAt: Date | null;

  @Column('uuid', { nullable: true })
  correctedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  correctedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  correctionReason: string | null;

  @Column({ type: 'text', nullable: true })
  disputeReason: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
