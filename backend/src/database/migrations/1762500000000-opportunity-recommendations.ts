import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityRecommendations1762500000000 implements MigrationInterface {
  name = 'OpportunityRecommendations1762500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS opportunity_recommendations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "opportunityId" uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        "artisanId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "groupId" uuid REFERENCES opportunity_groups(id) ON DELETE SET NULL,
        score numeric(5,2) NOT NULL,
        confidence varchar NOT NULL DEFAULT 'low',
        reasons jsonb NOT NULL DEFAULT '[]',
        status varchar NOT NULL DEFAULT 'suggested',
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        UNIQUE ("opportunityId", "artisanId")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS opportunity_recommendations');
  }
}
