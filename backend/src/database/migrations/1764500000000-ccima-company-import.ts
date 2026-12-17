import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CcimaCompanyImport1764500000000 implements MigrationInterface {
  name = 'CcimaCompanyImport1764500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "company_prospects"
        ADD COLUMN "ccimaRecordId" integer,
        ADD COLUMN "contactName" text,
        ADD COLUMN "contactPhone" text,
        ADD COLUMN "contactEmail" text,
        ADD COLUMN "contactReviewAt" timestamptz,
        ADD COLUMN "contactClearedAt" timestamptz,
        ADD COLUMN "contactClearedById" uuid
    `);
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_company_prospects_source_url"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_1bf39c25061850753f2f01b5ad"');
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_company_prospects_source_url" ON "company_prospects" ("sourceUrl") WHERE "ccimaRecordId" IS NULL');
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_company_prospects_ccima_record_id" ON "company_prospects" ("ccimaRecordId")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const duplicates: { exists: boolean }[] = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM "company_prospects" GROUP BY "sourceUrl" HAVING count(*) > 1
      ) AS "exists"
    `);
    if (duplicates[0].exists) throw new Error('Impossible d’annuler la migration : plusieurs prospects partagent une source.');
    await queryRunner.query('DROP INDEX "IDX_company_prospects_ccima_record_id"');
    await queryRunner.query('DROP INDEX "IDX_company_prospects_source_url"');
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_company_prospects_source_url" ON "company_prospects" ("sourceUrl")');
    await queryRunner.query('ALTER TABLE "company_prospects" DROP COLUMN "ccimaRecordId", DROP COLUMN "contactName", DROP COLUMN "contactPhone", DROP COLUMN "contactEmail", DROP COLUMN "contactReviewAt", DROP COLUMN "contactClearedAt", DROP COLUMN "contactClearedById"');
  }
}
