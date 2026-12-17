import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('prospecting_whatsapp_messages')
@Index('IDX_prospecting_whatsapp_provider_id', ['providerMessageId'], { unique: true })
@Index('IDX_prospecting_whatsapp_created', ['createdAt'])
export class ProspectingWhatsAppMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  providerMessageId: string;

  @Column({ type: 'varchar', length: 255 })
  senderId: string;

  @Column({ type: 'varchar', length: 40 })
  messageType: string;

  @Column({ type: 'text', nullable: true })
  text: string | null;

  @Column({ type: 'varchar', length: 20 })
  classification: 'interested' | 'declined' | 'other';

  @Column({ type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  sourceLeadId: string | null;

  @Column({ type: 'uuid', nullable: true })
  associatedById: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'closed';

  @Column({ type: 'uuid', nullable: true })
  closedById: string | null;

  @Column({ type: 'varchar', length: 20, default: 'none' })
  replyStatus: 'none' | 'sending' | 'submitted' | 'uncertain';

  @Column({ type: 'text', nullable: true })
  replyText: string | null;

  @Column({ type: 'uuid', nullable: true })
  replyApprovedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  replyApprovedAt: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  replyProviderId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
