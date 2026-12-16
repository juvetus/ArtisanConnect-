import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OpportunityContractCorrections1763800000000 implements MigrationInterface {
  name = 'OpportunityContractCorrections1763800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "opportunity_contracts"
      ADD COLUMN "invalidatedAt" timestamptz,
      ADD COLUMN "invalidatedById" uuid REFERENCES "users"("id"),
      ADD COLUMN "invalidationReason" text,
      ADD COLUMN "replacesContractId" uuid REFERENCES "opportunity_contracts"("id"),
      ADD CONSTRAINT "CHK_opportunity_contract_invalidation" CHECK (
        ("invalidatedAt" IS NULL AND "invalidatedById" IS NULL AND "invalidationReason" IS NULL)
        OR ("invalidatedAt" IS NOT NULL AND "invalidatedById" IS NOT NULL AND "invalidationReason" IS NOT NULL AND length(trim("invalidationReason")) > 0 AND "status" = 'validated')
      ),
      ADD CONSTRAINT "CHK_opportunity_contract_not_self_replacement" CHECK ("replacesContractId" IS DISTINCT FROM "id")`);
    await queryRunner.query('DROP INDEX "IDX_opportunity_contracts_active_reference"');
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_opportunity_contracts_active_reference"
      ON "opportunity_contracts" ("followUpId", lower(trim("reference"))) WHERE "status" <> 'rejected' AND "invalidatedAt" IS NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_opportunity_contracts_replacement"
      ON "opportunity_contracts" ("replacesContractId") WHERE "replacesContractId" IS NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!queryRunner.isTransactionActive) throw new Error('Une transaction est requise pour annuler cette migration');
    await queryRunner.query('LOCK TABLE "opportunity_contracts" IN ACCESS EXCLUSIVE MODE');
    const rows: { exists: boolean }[] = await queryRunner.query(
      'SELECT EXISTS (SELECT 1 FROM "opportunity_contracts" WHERE "invalidatedAt" IS NOT NULL OR "replacesContractId" IS NOT NULL) AS "exists"',
    );
    if (rows[0].exists) throw new Error('Impossible de supprimer les corrections de contrat existantes');
    await queryRunner.query('DROP INDEX "IDX_opportunity_contracts_replacement"');
    await queryRunner.query('DROP INDEX "IDX_opportunity_contracts_active_reference"');
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_opportunity_contracts_active_reference"
      ON "opportunity_contracts" ("followUpId", lower(trim("reference"))) WHERE "status" <> 'rejected'`);
    await queryRunner.query(`ALTER TABLE "opportunity_contracts"
      DROP CONSTRAINT "CHK_opportunity_contract_not_self_replacement",
      DROP CONSTRAINT "CHK_opportunity_contract_invalidation",
      DROP COLUMN "replacesContractId", DROP COLUMN "invalidationReason", DROP COLUMN "invalidatedById", DROP COLUMN "invalidatedAt"`);
  }
}
