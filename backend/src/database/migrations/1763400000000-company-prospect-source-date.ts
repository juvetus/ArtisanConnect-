import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyProspectSourceDate1763400000000 implements MigrationInterface {
  name = 'CompanyProspectSourceDate1763400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "company_prospects" ADD COLUMN IF NOT EXISTS "sourceObservedOn" date');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "company_prospects" DROP COLUMN IF EXISTS "sourceObservedOn"');
  }
}
