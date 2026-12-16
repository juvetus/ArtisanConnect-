import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyProspectRevisions1763300000000 implements MigrationInterface {
  name = 'CompanyProspectRevisions1763300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "company_prospects" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 0');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_prospect_revisions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "prospectId" uuid NOT NULL REFERENCES "company_prospects"("id"),
        "revision" integer NOT NULL,
        "previousValues" jsonb NOT NULL,
        "updatedValues" jsonb NOT NULL,
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_prospect_revisions_version" ON "company_prospect_revisions" ("prospectId", "revision")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "company_prospect_revisions"');
    await queryRunner.query('ALTER TABLE "company_prospects" DROP COLUMN IF EXISTS "revision"');
  }
}
