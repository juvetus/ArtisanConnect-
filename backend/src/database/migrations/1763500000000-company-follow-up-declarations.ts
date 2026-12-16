import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyFollowUpDeclarations1763500000000 implements MigrationInterface {
  name = 'CompanyFollowUpDeclarations1763500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "company_opportunity_follow_up_events"
      ADD COLUMN "origin" varchar NOT NULL DEFAULT 'internal',
      ADD CONSTRAINT "CHK_company_follow_up_event_origin"
        CHECK ("origin" = 'internal' OR ("origin" = 'company' AND "type" IN ('application', 'result')))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { exists: boolean }[] = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "company_opportunity_follow_up_events" WHERE "origin" = 'company') AS "exists"`,
    );
    if (rows[0].exists) throw new Error('Impossible de supprimer la distinction des déclarations entreprise existantes');
    await queryRunner.query(`ALTER TABLE "company_opportunity_follow_up_events"
      DROP CONSTRAINT "CHK_company_follow_up_event_origin", DROP COLUMN "origin"`);
  }
}
