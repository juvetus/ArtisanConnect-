import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ArtisanProspects1764100000000 implements MigrationInterface {
  name = 'ArtisanProspects1764100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "artisan_prospects" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "email" varchar(254) NOT NULL,
        "phone" varchar(32),
        "trade" varchar(120) NOT NULL,
        "region" varchar(200) NOT NULL,
        "sourceProposalId" uuid NOT NULL REFERENCES "external_group_proposals"("id") ON DELETE RESTRICT,
        "sourceGroupName" varchar(255) NOT NULL,
        "sourceGroupUrl" varchar(1000) NOT NULL,
        "whatsappOptIn" boolean NOT NULL DEFAULT false,
        "whatsappOptInAt" timestamptz,
        "emailConsentAt" timestamptz NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'pending'
          CHECK ("status" IN ('pending', 'invited', 'rejected')),
        "invitationId" uuid REFERENCES "artisan_invitations"("id") ON DELETE SET NULL,
        "reviewedBy" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "reviewedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_artisan_prospects_whatsapp_consent" CHECK (
          NOT "whatsappOptIn" OR ("phone" IS NOT NULL AND "whatsappOptInAt" IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('CREATE INDEX "IDX_artisan_prospects_email_status" ON "artisan_prospects" ("email", "status")');
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_artisan_prospects_active_email"
      ON "artisan_prospects" ("email")
      WHERE "status" IN ('pending', 'invited')
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "artisan_prospects"');
  }
}
