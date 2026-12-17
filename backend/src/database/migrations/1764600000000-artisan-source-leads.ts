import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ArtisanSourceLeads1764600000000 implements MigrationInterface {
  name = 'ArtisanSourceLeads1764600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "artisan_source_leads" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "source" varchar(20) NOT NULL,
        "sourceKey" varchar(100) NOT NULL,
        "kind" varchar(20) NOT NULL,
        "sourceUrl" text NOT NULL,
        "name" text NOT NULL,
        "location" text NOT NULL DEFAULT '',
        "activity" text NOT NULL DEFAULT '',
        "contactName" text,
        "contactPhone" text,
        "contactEmail" text,
        "contactReviewAt" timestamptz,
        "contactClearedAt" timestamptz,
        "contactClearedById" uuid,
        "createdById" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_artisan_source_leads_source_key" ON "artisan_source_leads" ("source", "sourceKey")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { exists: boolean }[] = await queryRunner.query('SELECT EXISTS (SELECT 1 FROM "artisan_source_leads") AS "exists"');
    if (rows[0].exists) throw new Error('Impossible d’annuler la migration : des prospects sources existent.');
    await queryRunner.query('DROP TABLE "artisan_source_leads"');
  }
}
