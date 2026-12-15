import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityCollectionQuality1762400000000 implements MigrationInterface {
  name = 'OpportunityCollectionQuality1762400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "opportunities" ADD COLUMN IF NOT EXISTS "fingerprint" character varying',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_watch_runs" ADD COLUMN IF NOT EXISTS "duplicateCount" integer NOT NULL DEFAULT 0',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_watch_runs" ADD COLUMN IF NOT EXISTS "expiredCount" integer NOT NULL DEFAULT 0',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "IDX_opportunities_fingerprint" ON "opportunities" ("fingerprint") WHERE "fingerprint" IS NOT NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_opportunities_fingerprint"');
    await queryRunner.query(
      'ALTER TABLE "opportunity_watch_runs" DROP COLUMN IF EXISTS "expiredCount"',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_watch_runs" DROP COLUMN IF EXISTS "duplicateCount"',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunities" DROP COLUMN IF EXISTS "fingerprint"',
    );
  }
}
