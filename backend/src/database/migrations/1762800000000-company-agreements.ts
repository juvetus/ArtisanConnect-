import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyAgreements1762800000000 implements MigrationInterface {
  name = 'CompanyAgreements1762800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_agreements" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "prospectId" uuid NOT NULL REFERENCES "company_prospects"("id"),
        "agreementReference" varchar(200) NOT NULL,
        "termsVersion" varchar(100) NOT NULL,
        "signedOn" date NOT NULL,
        "commissionBasisPoints" integer NOT NULL CHECK ("commissionBasisPoints" BETWEEN 0 AND 10000),
        "verifiedById" uuid NOT NULL REFERENCES "users"("id"),
        "verifiedAt" timestamptz NOT NULL DEFAULT now(),
        "revokedAt" timestamptz,
        "revokedById" uuid REFERENCES "users"("id"),
        "revocationReason" text,
        CONSTRAINT "CHK_company_agreement_revocation" CHECK (
          ("revokedAt" IS NULL AND "revokedById" IS NULL AND "revocationReason" IS NULL)
          OR ("revokedAt" IS NOT NULL AND "revokedById" IS NOT NULL AND "revocationReason" IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_agreements_active_prospect" ON "company_agreements" ("prospectId") WHERE "revokedAt" IS NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "company_agreements"');
  }
}
