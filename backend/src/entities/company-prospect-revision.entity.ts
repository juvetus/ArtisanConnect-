import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export interface CompanyProspectDetails {
  name: string;
  sourceUrl: string;
  sourceObservedOn: string | null;
  activity: string;
  location: string;
  trades: string[];
}

type CompanyProspectSnapshot = Omit<CompanyProspectDetails, 'sourceObservedOn'> & { sourceObservedOn?: string | null };

@Entity('company_prospect_revisions')
@Index('IDX_company_prospect_revisions_version', ['prospectId', 'revision'], { unique: true })
export class CompanyProspectRevision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  prospectId: string;

  @Column('integer')
  revision: number;

  @Column('jsonb')
  previousValues: CompanyProspectSnapshot;

  @Column('jsonb')
  updatedValues: CompanyProspectSnapshot;

  @Column('uuid')
  createdById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
