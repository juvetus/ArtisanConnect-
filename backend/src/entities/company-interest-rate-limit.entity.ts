import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('company_interest_rate_limits')
export class CompanyInterestRateLimit {
  @PrimaryColumn({ length: 64 })
  keyHash: string;

  @PrimaryColumn({ type: 'bigint' })
  window: string;

  @Column({ type: 'integer' })
  attempts: number;
}
