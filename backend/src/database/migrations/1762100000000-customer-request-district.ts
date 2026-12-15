import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerRequestDistrict1762100000000 implements MigrationInterface {
  name = 'CustomerRequestDistrict1762100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "customer_requests" ADD COLUMN IF NOT EXISTS "district" character varying',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "customer_requests" DROP COLUMN IF EXISTS "district"',
    );
  }
}
