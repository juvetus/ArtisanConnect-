import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityCommissions1763900000000 implements MigrationInterface {
  name = 'OpportunityCommissions1763900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "opportunity_commissions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "contractId" uuid NOT NULL UNIQUE REFERENCES "opportunity_contracts"("id"),
        "currency" varchar(3) NOT NULL CHECK ("currency" ~ '^[A-Z]{3}$'),
        "contractAmountExcludingTax" numeric(18,2) NOT NULL CHECK ("contractAmountExcludingTax" > 0),
        "basisPoints" integer NOT NULL CHECK ("basisPoints" BETWEEN 0 AND 10000),
        "totalAmount" numeric(18,2) NOT NULL CHECK ("totalAmount" >= 0),
        "allocations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "status" varchar NOT NULL DEFAULT 'calculated'
          CHECK ("status" IN ('calculated', 'validated', 'paid', 'cancelled', 'disputed')),
        "paidAmount" numeric(18,2) NOT NULL DEFAULT 0 CHECK ("paidAmount" >= 0),
        "paymentReference" varchar(200),
        "paidAt" timestamptz,
        "calculatedById" uuid NOT NULL REFERENCES "users"("id"),
        "calculatedAt" timestamptz NOT NULL DEFAULT now(),
        "validatedById" uuid REFERENCES "users"("id"),
        "validatedAt" timestamptz,
        "correctedById" uuid REFERENCES "users"("id"),
        "correctedAt" timestamptz,
        "correctionReason" text,
        "disputeReason" text,
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_opportunity_commissions_validation" CHECK (
          ("status" = 'calculated' AND "validatedAt" IS NULL AND "validatedById" IS NULL)
          OR ("status" IN ('validated', 'paid') AND "validatedAt" IS NOT NULL AND "validatedById" IS NOT NULL)
          OR ("status" IN ('cancelled', 'disputed') AND
            (("validatedAt" IS NULL AND "validatedById" IS NULL) OR ("validatedAt" IS NOT NULL AND "validatedById" IS NOT NULL)))
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "opportunity_commissions"');
  }
}
