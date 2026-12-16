import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyProspects1762700000000 implements MigrationInterface {
  name = 'CompanyProspects1762700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_prospects" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(200) NOT NULL,
        "sourceUrl" text NOT NULL,
        "activity" text NOT NULL,
        "location" varchar(200) NOT NULL DEFAULT '',
        "trades" text[] NOT NULL DEFAULT '{}',
        "status" varchar NOT NULL DEFAULT 'pending',
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "reviewedById" uuid REFERENCES "users"("id"),
        "reviewedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_prospects_source_url" ON "company_prospects" ("sourceUrl")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "company_prospects"');
  }
}
