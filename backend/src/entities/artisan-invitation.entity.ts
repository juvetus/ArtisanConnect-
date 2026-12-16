import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type ArtisanInvitationStatus = 'sending' | 'sent' | 'registered' | 'accepted' | 'expired' | 'failed';

@Entity({ name: 'artisan_invitations' })
@Index('IDX_artisan_invitations_token_hash', ['tokenHash'], { unique: true })
@Index('IDX_artisan_invitations_email_status', ['email', 'status'])
@Index('UQ_artisan_invitations_active_email', ['email'], { unique: true, where: `"status" IN ('sending', 'sent', 'registered')` })
@Index('UQ_artisan_invitations_registered_user', ['registeredUserId'], { unique: true, where: '"registeredUserId" IS NOT NULL' })
export class ArtisanInvitation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  whatsappPhone!: string | null;

  @Column({ type: 'boolean', default: false })
  whatsappOptIn!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappOptInAt!: Date | null;

  @Column({ type: 'varchar', length: 64 })
  tokenHash!: string;

  @Column({ type: 'varchar', length: 20, default: 'sending' })
  status!: ArtisanInvitationStatus;

  @Column({ type: 'uuid' })
  createdById!: string;

  @Column({ type: 'uuid', nullable: true })
  registeredUserId!: string | null;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  emailSentAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappSentAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  registeredAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
