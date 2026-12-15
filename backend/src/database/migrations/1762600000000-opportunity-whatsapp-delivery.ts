import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityWhatsAppDelivery1762600000000 implements MigrationInterface {
  name = 'OpportunityWhatsAppDelivery1762600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" ADD COLUMN IF NOT EXISTS "providerMessageId" character varying',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" ADD COLUMN IF NOT EXISTS "providerStatus" character varying',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" ADD COLUMN IF NOT EXISTS "providerErrorCode" character varying',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "IDX_opportunity_deliveries_provider_message_id" ON "opportunity_deliveries" ("providerMessageId") WHERE "providerMessageId" IS NOT NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_opportunity_deliveries_provider_message_id"');
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" DROP COLUMN IF EXISTS "providerErrorCode"',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" DROP COLUMN IF EXISTS "providerStatus"',
    );
    await queryRunner.query(
      'ALTER TABLE "opportunity_deliveries" DROP COLUMN IF EXISTS "providerMessageId"',
    );
  }
}
