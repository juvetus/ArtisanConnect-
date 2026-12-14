import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ExternalGroupConnector, type ExternalGroupPlatform } from './external-group-connector.entity.js';

export type ExternalGroupProposalStatus =
  | 'proposed'
  | 'approved'
  | 'rejected'
  | 'request_prepared'
  | 'request_sent';

@Entity('external_group_proposals')
@Index(['connectorId', 'externalId'], { unique: true })
export class ExternalGroupProposal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => ExternalGroupConnector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connectorId' })
  connector: ExternalGroupConnector;

  @Column({ type: 'varchar', length: 32 })
  platform: ExternalGroupPlatform;

  @Column({ type: 'varchar', length: 255 })
  externalId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 1000 })
  url: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  region: string | null;

  @Column({ type: 'integer', default: 0 })
  relevanceScore: number;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar', length: 32, default: 'proposed' })
  status: ExternalGroupProposalStatus;

  @Column({ type: 'text', nullable: true })
  requestMessage: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string | null;

  @Column({ type: 'timestamp', nullable: true })
  requestPreparedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  requestSentAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
