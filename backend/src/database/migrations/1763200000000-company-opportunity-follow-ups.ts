import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyOpportunityFollowUps1763200000000 implements MigrationInterface {
  name = 'CompanyOpportunityFollowUps1763200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_opportunity_follow_ups" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "prospectId" uuid NOT NULL REFERENCES "company_prospects"("id"),
        "opportunityId" uuid NOT NULL REFERENCES "opportunities"("id"),
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_opportunity_follow_ups_unique" ON "company_opportunity_follow_ups" ("prospectId", "opportunityId")');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_opportunity_follow_up_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "followUpId" uuid NOT NULL REFERENCES "company_opportunity_follow_ups"("id"),
        "type" varchar NOT NULL CHECK ("type" IN ('connection', 'application', 'result', 'note')),
        "details" text NOT NULL CHECK (length(trim("details")) > 0),
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_company_follow_up_events_history" ON "company_opportunity_follow_up_events" ("followUpId", "createdAt")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "company_opportunity_follow_up_events"');
    await queryRunner.query('DROP TABLE IF EXISTS "company_opportunity_follow_ups"');
  }
}
