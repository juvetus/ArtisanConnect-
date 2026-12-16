import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('opportunity_disclosures')
@Index('IDX_opportunity_disclosures_active', ['agreementId', 'opportunityId', 'recipientId'], { unique: true, where: '"revokedAt" IS NULL' })
export class OpportunityDisclosure {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  agreementId: string;

  @Column('uuid')
  opportunityId: string;

  @Column('uuid')
  recipientId: string;

  @Column({ type: 'uuid', nullable: true })
  companyAccountLinkId: string | null;

  @Column('uuid')
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  revokedById: string | null;

  @Column({ type: 'text', nullable: true })
  revocationReason: string | null;
}
