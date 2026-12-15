import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PartnershipRequests1761900000000 implements MigrationInterface {
  name = 'PartnershipRequests1761900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "partnership_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "organizationName" varchar(200) NOT NULL,
        "contactName" varchar(200) NOT NULL,
        "email" varchar(254) NOT NULL,
        "phone" varchar(32),
        "city" varchar(120),
        "district" varchar(120),
        "message" text NOT NULL,
        "status" varchar(32) NOT NULL DEFAULT 'pending',
        "adminNotes" text,
        "reviewedById" uuid,
        "reviewedAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_partnership_requests" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_partnership_requests_reviewed_by') THEN
          ALTER TABLE "partnership_requests"
          ADD CONSTRAINT "FK_partnership_requests_reviewed_by"
          FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "partnership_requests"');
  }
}
