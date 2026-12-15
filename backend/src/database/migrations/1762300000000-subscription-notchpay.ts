import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SubscriptionNotchPay1762300000000 implements MigrationInterface {
  name = 'SubscriptionNotchPay1762300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "paymentTransactionId" character varying',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "subscriptions" DROP COLUMN IF EXISTS "paymentTransactionId"',
    );
  }
}
