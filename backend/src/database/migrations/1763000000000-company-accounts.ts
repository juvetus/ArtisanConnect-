import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyAccounts1763000000000 implements MigrationInterface {
  name = 'CompanyAccounts1763000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TYPE "users_role_enum" ADD VALUE IF NOT EXISTS \'company\'');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_account_links" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "prospectId" uuid NOT NULL REFERENCES "company_prospects"("id"),
        "userId" uuid NOT NULL REFERENCES "users"("id"),
        "evidenceReference" varchar(200) NOT NULL,
        "verifiedById" uuid NOT NULL REFERENCES "users"("id"),
        "verifiedAt" timestamptz NOT NULL DEFAULT now(),
        "revokedAt" timestamptz,
        "revokedById" uuid REFERENCES "users"("id"),
        "revocationReason" text,
        CONSTRAINT "CHK_company_account_link_revocation" CHECK (
          ("revokedAt" IS NULL AND "revokedById" IS NULL AND "revocationReason" IS NULL)
          OR ("revokedAt" IS NOT NULL AND "revokedById" IS NOT NULL AND "revocationReason" IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_account_links_active" ON "company_account_links" ("prospectId", "userId") WHERE "revokedAt" IS NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "company_account_links"');
    // PostgreSQL ne permet pas de retirer une valeur enum sans reconstruire le type.
  }
}
