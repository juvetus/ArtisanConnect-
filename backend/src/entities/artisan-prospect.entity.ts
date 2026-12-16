import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ExternalGroupProposal } from './external-group-proposal.entity.js';
import { ArtisanInvitation } from './artisan-invitation.entity.js';

export type ArtisanProspectStatus = 'pending' | 'invited' | 'rejected';

@Entity('artisan_prospects')
@Index(['email', 'status'])
export class ArtisanProspect {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 120 })
  trade: string;

  @Column({ type: 'varchar', length: 200 })
  region: string;

  @Column({ type: 'uuid' })
  sourceProposalId: string;

  @ManyToOne(() => ExternalGroupProposal, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sourceProposalId' })
  sourceProposal: ExternalGroupProposal;

  @Column({ type: 'varchar', length: 255 })
  sourceGroupName: string;

  @Column({ type: 'varchar', length: 1000 })
  sourceGroupUrl: string;

  @Column({ type: 'boolean', default: false })
  whatsappOptIn: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappOptInAt: Date | null;

  @Column({ type: 'timestamptz' })
  emailConsentAt: Date;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ArtisanProspectStatus;

  @Column({ type: 'uuid', nullable: true })
  invitationId: string | null;

  @ManyToOne(() => ArtisanInvitation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invitationId' })
  invitation: ArtisanInvitation | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
