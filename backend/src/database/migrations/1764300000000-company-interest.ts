import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyInterest1764300000000 implements MigrationInterface {
  name = 'CompanyInterest1764300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "company_interests" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(200) NOT NULL,
        "activity" text NOT NULL,
        "location" varchar(200) NOT NULL,
        "trades" text[] NOT NULL,
        "phone" varchar(20),
        "email" varchar(254),
        "sourceProposalId" uuid NOT NULL REFERENCES "external_group_proposals"("id") ON DELETE RESTRICT,
        "whatsappConsentAt" timestamptz,
        "emailConsentAt" timestamptz,
        "consentVersion" varchar(32) NOT NULL,
        "withdrawalTokenHash" varchar(64) NOT NULL,
        "withdrawnAt" timestamptz,
        "withdrawnById" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CHECK (("phone" IS NOT NULL AND "whatsappConsentAt" IS NOT NULL) OR ("email" IS NOT NULL AND "emailConsentAt" IS NOT NULL))
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_company_interests_active_phone" ON "company_interests" ("phone") WHERE "withdrawnAt" IS NULL AND "phone" IS NOT NULL');
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_company_interests_active_email" ON "company_interests" ("email") WHERE "withdrawnAt" IS NULL AND "email" IS NOT NULL');
    await queryRunner.query(`
      CREATE TABLE "company_interest_deliveries" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "interestId" uuid NOT NULL REFERENCES "company_interests"("id") ON DELETE RESTRICT,
        "opportunityId" uuid NOT NULL REFERENCES "opportunities"("id") ON DELETE RESTRICT,
        "approvedById" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "channel" varchar(16) NOT NULL CHECK ("channel" IN ('email', 'whatsapp')),
        "status" varchar(16) NOT NULL CHECK ("status" IN ('sending', 'sent', 'failed')),
        "providerMessageId" varchar,
        "error" text,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        UNIQUE ("interestId", "opportunityId", "channel")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "company_interest_rate_limits" (
        "keyHash" varchar(64) NOT NULL,
        "window" bigint NOT NULL,
        "attempts" integer NOT NULL,
        PRIMARY KEY ("keyHash", "window")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "company_interest_rate_limits"');
    await queryRunner.query('DROP TABLE "company_interest_deliveries"');
    await queryRunner.query('DROP TABLE "company_interests"');
  }
}
