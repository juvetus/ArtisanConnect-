import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('company_prospects')
@Index('IDX_company_prospects_source_url', ['sourceUrl'], { unique: true, where: '"ccimaRecordId" IS NULL' })
@Index('IDX_company_prospects_ccima_record_id', ['ccimaRecordId'], { unique: true })
export class CompanyProspect {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  sourceUrl: string;

  @Column({ type: 'integer', nullable: true })
  ccimaRecordId: number | null;

  @Column({ type: 'text', nullable: true })
  contactName: string | null;

  @Column({ type: 'text', nullable: true })
  contactPhone: string | null;

  @Column({ type: 'text', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  contactReviewAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  contactClearedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  contactClearedById: string | null;

  @Column({ type: 'date', nullable: true })
  sourceObservedOn: string | null;

  @Column('text')
  activity: string;

  @Column({ length: 200, default: '' })
  location: string;

  @Column('text', { array: true, default: '{}' })
  trades: string[];

  @Column({ default: 'pending' })
  status: 'pending' | 'verified' | 'rejected';

  @Column({ type: 'integer', default: 0 })
  revision: number;

  @Column('uuid')
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
