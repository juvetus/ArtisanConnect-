import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('artisan_source_leads')
@Index('IDX_artisan_source_leads_source_key', ['source', 'sourceKey'], { unique: true })
export class ArtisanSourceLead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  source: 'sigemib' | 'minpmeesa';

  @Column({ type: 'varchar', length: 100 })
  sourceKey: string;

  @Column({ type: 'varchar', length: 20 })
  kind: 'artisan' | 'village';

  @Column({ type: 'text' })
  sourceUrl: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', default: '' })
  location: string;

  @Column({ type: 'text', default: '' })
  activity: string;

  @Column({ type: 'text', nullable: true })
  contactName: string | null;

  @Column({ type: 'text', nullable: true })
  contactPhone: string | null;

  @Column({ type: 'text', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  contactReviewAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  contactClearedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  contactClearedById: string | null;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
