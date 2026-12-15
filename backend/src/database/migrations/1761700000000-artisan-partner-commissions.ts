import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ArtisanPartnerCommissions1761700000000 implements MigrationInterface {
  name = 'ArtisanPartnerCommissions1761700000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "partnerId" uuid');
    await runner.query('ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "partnerCommissionRate" numeric(5, 4)');
    await runner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_users_partner_id') THEN
          ALTER TABLE "users"
          ADD CONSTRAINT "FK_users_partner_id"
          FOREIGN KEY ("partnerId") REFERENCES "users"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    for (const table of ['orders', 'service_orders']) {
      await runner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "partnerId" uuid`);
      await runner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "partnerCommission" numeric(12, 2) NOT NULL DEFAULT 0`);
      await runner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "commissionRate" numeric(5, 4)`);
      await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_partnerId" ON "${table}" ("partnerId")`);
    }
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_partner_id"');
    await runner.query('ALTER TABLE "users" DROP COLUMN IF EXISTS "partnerCommissionRate"');
    await runner.query('ALTER TABLE "users" DROP COLUMN IF EXISTS "partnerId"');
    for (const table of ['orders', 'service_orders']) {
      await runner.query(`DROP INDEX IF EXISTS "IDX_${table}_partnerId"`);
      await runner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "commissionRate"`);
      await runner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "partnerCommission"`);
      await runner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "partnerId"`);
    }
  }
}
