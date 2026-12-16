import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AgentAutomation1764200000000 implements MigrationInterface {
  name = 'AgentAutomation1764200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "agent_executions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "agent" varchar(32) NOT NULL,
        "trigger" varchar(32) NOT NULL,
        "outcome" varchar(32) NOT NULL,
        "confidence" smallint,
        "automatic" boolean NOT NULL DEFAULT false,
        "requestId" uuid,
        "details" jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_agent_executions_confidence" CHECK (
          "confidence" IS NULL OR ("confidence" >= 0 AND "confidence" <= 100)
        )
      )
    `);
    await queryRunner.query('CREATE INDEX "IDX_agent_executions_agent_created" ON "agent_executions" ("agent", "createdAt")');
    await queryRunner.query('ALTER TABLE "customer_requests" ADD COLUMN "automaticReminderCount" integer NOT NULL DEFAULT 0');
    await queryRunner.query('ALTER TABLE "customer_requests" ADD COLUMN "lastAutomaticReminderAt" timestamptz');
    await queryRunner.query(`
      ALTER TABLE "customer_requests"
      ADD CONSTRAINT "CHK_customer_requests_automatic_reminder_count"
      CHECK ("automaticReminderCount" >= 0 AND "automaticReminderCount" <= 2)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "customer_requests" DROP CONSTRAINT "CHK_customer_requests_automatic_reminder_count"');
    await queryRunner.query('ALTER TABLE "customer_requests" DROP COLUMN "lastAutomaticReminderAt"');
    await queryRunner.query('ALTER TABLE "customer_requests" DROP COLUMN "automaticReminderCount"');
    await queryRunner.query('DROP TABLE "agent_executions"');
  }
}
