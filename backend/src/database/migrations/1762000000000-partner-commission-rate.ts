import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PartnerCommissionRate1762000000000 implements MigrationInterface {
  name = 'PartnerCommissionRate1762000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "partnerCommissionRate" numeric(5, 4)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN IF EXISTS "partnerCommissionRate"',
    );
  }
}
