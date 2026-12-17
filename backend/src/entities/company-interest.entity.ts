import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('company_interests')
@Index(['phone'], { unique: true, where: '"withdrawnAt" IS NULL AND "phone" IS NOT NULL' })
@Index(['email'], { unique: true, where: '"withdrawnAt" IS NULL AND "email" IS NOT NULL' })
export class CompanyInterest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  activity: string;

  @Column({ length: 200 })
  location: string;

  @Column('text', { array: true })
  trades: string[];

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @Column('uuid')
  sourceProposalId: string;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappConsentAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  emailConsentAt: Date | null;

  @Column({ length: 32 })
  consentVersion: string;

  @Column({ type: 'varchar', length: 64, select: false })
  withdrawalTokenHash: string;

  @Column({ type: 'timestamptz', nullable: true })
  withdrawnAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  withdrawnById: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('company_interest_deliveries')
@Index(['interestId', 'opportunityId', 'channel'], { unique: true })
export class CompanyInterestDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  interestId: string;

  @Column('uuid')
  opportunityId: string;

  @Column('uuid')
  approvedById: string;

  @Column({ length: 16 })
  channel: 'whatsapp' | 'email';

  @Column({ length: 16 })
  status: 'sending' | 'sent' | 'failed';

  @Column({ type: 'varchar', nullable: true })
  providerMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
