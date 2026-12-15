import type { MigrationInterface, QueryRunner } from 'typeorm';

export class NotchPayTransactions1762200000000 implements MigrationInterface {
  name = 'NotchPayTransactions1762200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "notchpayReference" character varying',
    );
    await queryRunner.query(
      'ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "notchpayTransactionId" character varying',
    );
    await queryRunner.query(
      'ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "notchpayAuthorizationUrl" text',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "IDX_payments_notchpay_reference" ON "payments" ("notchpayReference") WHERE "notchpayReference" IS NOT NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_payments_notchpay_reference"');
    await queryRunner.query(
      'ALTER TABLE "payments" DROP COLUMN IF EXISTS "notchpayAuthorizationUrl"',
    );
    await queryRunner.query(
      'ALTER TABLE "payments" DROP COLUMN IF EXISTS "notchpayTransactionId"',
    );
    await queryRunner.query(
      'ALTER TABLE "payments" DROP COLUMN IF EXISTS "notchpayReference"',
    );
  }
}
