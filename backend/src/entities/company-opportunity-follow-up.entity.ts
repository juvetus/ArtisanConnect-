import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('company_opportunity_follow_ups')
@Index('IDX_company_opportunity_follow_ups_unique', ['prospectId', 'opportunityId'], { unique: true })
export class CompanyOpportunityFollowUp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  prospectId: string;

  @Column('uuid')
  opportunityId: string;

  @Column('uuid')
  createdById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('company_opportunity_follow_up_events')
@Index('IDX_company_follow_up_events_history', ['followUpId', 'createdAt'])
export class CompanyOpportunityFollowUpEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  followUpId: string;

  @Column()
  type: 'connection' | 'application' | 'result' | 'note';

  @Column('text')
  details: string;

  @Column({ default: 'internal' })
  origin: 'internal' | 'company';

  @Column('uuid')
  createdById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
