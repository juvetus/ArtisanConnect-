import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AgentExecutionKey = 'qualification' | 'distribution' | 'follow-up' | 'prospecting';
export type AgentExecutionOutcome = 'completed' | 'needs_information' | 'review_required' | 'no_match' | 'failed';

@Entity('agent_executions')
@Index(['agent', 'createdAt'])
export class AgentExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32 })
  agent: AgentExecutionKey;

  @Column({ type: 'varchar', length: 32 })
  trigger: 'client' | 'admin' | 'artisan' | 'scheduler';

  @Column({ type: 'varchar', length: 32 })
  outcome: AgentExecutionOutcome;

  @Column({ type: 'smallint', nullable: true })
  confidence: number | null;

  @Column({ type: 'boolean', default: false })
  automatic: boolean;

  @Column({ type: 'uuid', nullable: true })
  requestId: string | null;

  @Column({ type: 'jsonb', default: {} })
  details: Record<string, number | string | boolean>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
