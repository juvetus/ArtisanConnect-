import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyConnectionDeclarations1763600000000 implements MigrationInterface {
  name = 'CompanyConnectionDeclarations1763600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "company_opportunity_follow_up_events"
      DROP CONSTRAINT "CHK_company_follow_up_event_origin",
      ADD CONSTRAINT "CHK_company_follow_up_event_origin"
        CHECK ("origin" = 'internal' OR ("origin" = 'company' AND "type" IN ('connection', 'application', 'result')))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { exists: boolean }[] = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "company_opportunity_follow_up_events" WHERE "origin" = 'company' AND "type" = 'connection') AS "exists"`,
    );
    if (rows[0].exists) throw new Error('Impossible de supprimer les déclarations de mise en relation existantes');
    await queryRunner.query(`ALTER TABLE "company_opportunity_follow_up_events"
      DROP CONSTRAINT "CHK_company_follow_up_event_origin",
      ADD CONSTRAINT "CHK_company_follow_up_event_origin"
        CHECK ("origin" = 'internal' OR ("origin" = 'company' AND "type" IN ('application', 'result')))`);
  }
}
