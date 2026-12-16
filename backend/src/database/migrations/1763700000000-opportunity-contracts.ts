import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityContracts1763700000000 implements MigrationInterface {
  name = 'OpportunityContracts1763700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "opportunity_contracts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "followUpId" uuid NOT NULL REFERENCES "company_opportunity_follow_ups"("id"),
        "agreementId" uuid NOT NULL REFERENCES "company_agreements"("id"),
        "artisanId" uuid NOT NULL REFERENCES "users"("id"),
        "groupId" uuid REFERENCES "opportunity_groups"("id"),
        "reference" varchar(200) NOT NULL CHECK (length(trim("reference")) > 0),
        "amountExcludingTax" numeric(18,2) NOT NULL CHECK ("amountExcludingTax" > 0),
        "currency" varchar(3) NOT NULL CHECK ("currency" ~ '^[A-Z]{3}$'),
        "status" varchar NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'validated', 'rejected')),
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "companyConfirmedById" uuid REFERENCES "users"("id"),
        "companyConfirmedAt" timestamptz,
        "artisanConfirmedAt" timestamptz,
        "reviewedById" uuid REFERENCES "users"("id"),
        "reviewedAt" timestamptz,
        "reviewReason" text,
        CHECK (("companyConfirmedById" IS NULL) = ("companyConfirmedAt" IS NULL)),
        CHECK (("status" = 'pending' AND "reviewedAt" IS NULL AND "reviewedById" IS NULL AND "reviewReason" IS NULL)
          OR ("status" = 'validated' AND "reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL AND "reviewReason" IS NULL AND "companyConfirmedAt" IS NOT NULL AND "artisanConfirmedAt" IS NOT NULL)
          OR ("status" = 'rejected' AND "reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL AND "reviewReason" IS NOT NULL AND length(trim("reviewReason")) > 0))
      )
    `);
    await queryRunner.query('CREATE INDEX "IDX_opportunity_contracts_follow_up" ON "opportunity_contracts" ("followUpId")');
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_opportunity_contracts_active_reference"
      ON "opportunity_contracts" ("followUpId", lower(trim("reference"))) WHERE "status" <> 'rejected'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { exists: boolean }[] = await queryRunner.query('SELECT EXISTS (SELECT 1 FROM "opportunity_contracts") AS "exists"');
    if (rows[0].exists) throw new Error('Impossible de supprimer des dossiers de contrat existants');
    await queryRunner.query('DROP TABLE "opportunity_contracts"');
  }
}
