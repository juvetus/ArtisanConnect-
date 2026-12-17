import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ProspectingWhatsAppMessages1764700000000 implements MigrationInterface {
  name = 'ProspectingWhatsAppMessages1764700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "prospecting_whatsapp_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "providerMessageId" varchar(255) NOT NULL,
        "senderId" varchar(255) NOT NULL,
        "messageType" varchar(40) NOT NULL,
        "text" text,
        "classification" varchar(20) NOT NULL,
        "receivedAt" timestamptz NOT NULL,
        "sourceLeadId" uuid,
        "associatedById" uuid,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "closedById" uuid,
        "replyStatus" varchar(20) NOT NULL DEFAULT 'none',
        "replyText" text,
        "replyApprovedById" uuid,
        "replyApprovedAt" timestamptz,
        "replyProviderId" varchar(255),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_prospecting_wa_classification" CHECK ("classification" IN ('interested', 'declined', 'other')),
        CONSTRAINT "CHK_prospecting_wa_status" CHECK ("status" IN ('pending', 'closed')),
        CONSTRAINT "CHK_prospecting_wa_reply_status" CHECK ("replyStatus" IN ('none', 'sending', 'submitted', 'uncertain'))
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_prospecting_whatsapp_provider_id" ON "prospecting_whatsapp_messages" ("providerMessageId")');
    await queryRunner.query('CREATE INDEX "IDX_prospecting_whatsapp_created" ON "prospecting_whatsapp_messages" ("createdAt")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { exists: boolean }[] = await queryRunner.query('SELECT EXISTS (SELECT 1 FROM "prospecting_whatsapp_messages") AS "exists"');
    if (rows[0].exists) throw new Error('Impossible d’annuler la migration : des messages WhatsApp existent.');
    await queryRunner.query('DROP TABLE "prospecting_whatsapp_messages"');
  }
}
