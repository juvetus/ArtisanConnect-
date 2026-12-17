import { CanActivate, ExecutionContext, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import { DataSource } from 'typeorm';

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 20;

@Injectable()
export class CompanyInterestRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(CompanyInterestRateLimitGuard.name);

  constructor(private readonly db: DataSource, private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext) {
    const secret = this.config.get<string>('COMPANY_INTEREST_RATE_LIMIT_SECRET')?.trim();
    const ip = context.switchToHttp().getRequest<Request>().ip;
    if (!secret || secret.length < 32 || !ip) {
      throw new ServiceUnavailableException('Protection du formulaire indisponible');
    }
    const key = createHmac('sha256', secret).update(ip).digest('hex');
    const window = Math.floor(Date.now() / WINDOW_MS);
    const rows: unknown[] = await this.db.query(`
      INSERT INTO "company_interest_rate_limits" ("keyHash", "window", "attempts")
      VALUES ($1, $2, 1)
      ON CONFLICT ("keyHash", "window") DO UPDATE
      SET "attempts" = "company_interest_rate_limits"."attempts" + 1
      WHERE "company_interest_rate_limits"."attempts" < $3
      RETURNING "attempts"
    `, [key, window, LIMIT]);
    if (!rows.length) throw new HttpException('Trop de tentatives. Réessayez plus tard.', 429);
    return true;
  }

  @Cron('0 * * * *')
  async cleanExpired() {
    try {
      await this.db.query('DELETE FROM "company_interest_rate_limits" WHERE "window" < $1', [Math.floor(Date.now() / WINDOW_MS) - 4]);
    } catch (error) {
      this.logger.error(`Nettoyage des limites : ${error instanceof Error ? error.message : 'erreur inconnue'}`);
    }
  }
}
