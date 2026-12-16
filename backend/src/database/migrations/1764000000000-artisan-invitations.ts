import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ArtisanInvitations1764000000000 implements MigrationInterface {
  name = 'ArtisanInvitations1764000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "artisan_invitations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "email" varchar(254) NOT NULL,
        "whatsappPhone" varchar(32),
        "whatsappOptIn" boolean NOT NULL DEFAULT false,
        "whatsappOptInAt" timestamptz,
        "tokenHash" varchar(64) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'sending'
          CHECK ("status" IN ('sending', 'sent', 'registered', 'accepted', 'expired', 'failed')),
        "createdById" uuid NOT NULL REFERENCES "users"("id"),
        "registeredUserId" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "expiresAt" timestamptz NOT NULL,
        "emailSentAt" timestamptz,
        "whatsappSentAt" timestamptz,
        "registeredAt" timestamptz,
        "acceptedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_artisan_invitations_whatsapp_consent" CHECK (
          NOT "whatsappOptIn" OR ("whatsappPhone" IS NOT NULL AND "whatsappOptInAt" IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_artisan_invitations_token_hash" ON "artisan_invitations" ("tokenHash")');
    await queryRunner.query('CREATE INDEX "IDX_artisan_invitations_email_status" ON "artisan_invitations" ("email", "status")');
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_artisan_invitations_active_email"
      ON "artisan_invitations" ("email")
      WHERE "status" IN ('sending', 'sent', 'registered')
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_artisan_invitations_registered_user"
      ON "artisan_invitations" ("registeredUserId")
      WHERE "registeredUserId" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "artisan_invitations"');
  }
}
