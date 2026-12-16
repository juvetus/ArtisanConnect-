import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('company_account_links')
@Index('IDX_company_account_links_active', ['prospectId', 'userId'], { unique: true, where: '"revokedAt" IS NULL' })
export class CompanyAccountLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  prospectId: string;

  @Column('uuid')
  userId: string;

  @Column({ length: 200 })
  evidenceReference: string;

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
