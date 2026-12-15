import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExternalGroupConnectors1761800000000 implements MigrationInterface {
  name = 'ExternalGroupConnectors1761800000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE IF NOT EXISTS "external_group_connectors" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "platform" varchar(32) NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "keywords" text[] NOT NULL DEFAULT '{}',
        "region" varchar(200),
        "lastSearchAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_external_group_connectors" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_external_group_connectors_platform" UNIQUE ("platform")
      )
    `);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS "external_group_proposals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "connectorId" uuid NOT NULL,
        "platform" varchar(32) NOT NULL,
        "externalId" varchar(255) NOT NULL,
        "name" varchar(255) NOT NULL,
        "url" varchar(1000) NOT NULL,
        "description" text,
        "region" varchar(200),
        "relevanceScore" integer NOT NULL DEFAULT 0,
        "reason" text NOT NULL,
        "status" varchar(32) NOT NULL DEFAULT 'proposed',
        "requestMessage" text,
        "reviewedBy" uuid,
        "reviewedAt" timestamp,
        "reviewNotes" text,
        "requestPreparedAt" timestamp,
        "requestSentAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_external_group_proposals" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_external_group_proposals_connector_external" UNIQUE ("connectorId", "externalId")
      )
    `);
    await runner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_external_group_proposals_connector') THEN
          ALTER TABLE "external_group_proposals"
          ADD CONSTRAINT "FK_external_group_proposals_connector"
          FOREIGN KEY ("connectorId") REFERENCES "external_group_connectors"("id") ON DELETE CASCADE;
        END IF;
      END $$;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE IF EXISTS "external_group_proposals"');
    await runner.query('DROP TABLE IF EXISTS "external_group_connectors"');
  }
}
