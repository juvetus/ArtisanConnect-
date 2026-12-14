import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type ExternalGroupPlatform = 'meta' | 'whatsapp' | 'linkedin' | 'google';

@Entity('external_group_connectors')
export class ExternalGroupConnector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 32 })
  platform: ExternalGroupPlatform;

  @Column({ type: 'boolean', default: false })
  enabled: boolean;

  @Column({ type: 'text', array: true, default: '{}' })
  keywords: string[];

  @Column({ type: 'varchar', length: 200, nullable: true })
  region: string | null;

  @Column({ type: 'timestamp', nullable: true })
  lastSearchAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
