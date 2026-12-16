import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityDisclosures1762900000000 implements MigrationInterface {
  name = 'OpportunityDisclosures1762900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "opportunity_disclosures" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "agreementId" uuid NOT NULL REFERENCES "company_agreements"("id"),
        "opportunityId" uuid NOT NULL REFERENCES "opportunities"("id"),
        "recipientId" uuid NOT NULL REFERENCES "users"("id"),
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "revokedAt" timestamptz,
        "revokedById" uuid REFERENCES "users"("id"),
        "revocationReason" text,
        CONSTRAINT "CHK_opportunity_disclosure_revocation" CHECK (
          ("revokedAt" IS NULL AND "revokedById" IS NULL AND "revocationReason" IS NULL)
          OR ("revokedAt" IS NOT NULL AND "revokedById" IS NOT NULL AND "revocationReason" IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_opportunity_disclosures_active" ON "opportunity_disclosures" ("agreementId", "opportunityId", "recipientId") WHERE "revokedAt" IS NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "opportunity_disclosures"');
  }
}
