import type { MigrationInterface, QueryRunner } from 'typeorm';

export class DisclosureCompanyLink1763100000000 implements MigrationInterface {
  name = 'DisclosureCompanyLink1763100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "opportunity_disclosures" ADD COLUMN IF NOT EXISTS "companyAccountLinkId" uuid REFERENCES "company_account_links"("id")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_disclosures_company_account_link" ON "opportunity_disclosures" ("companyAccountLinkId")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_disclosures_company_account_link"');
    await queryRunner.query('ALTER TABLE "opportunity_disclosures" DROP COLUMN IF EXISTS "companyAccountLinkId"');
  }
}
