import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { CompanyInterestService } from './company-interest.service.js';
import { CompanyInterestRateLimitGuard } from './company-interest-rate-limit.guard.js';

@Controller('company-interest')
export class CompanyInterestController {
  constructor(private readonly service: CompanyInterestService) {}

  @Public()
  @Get('trades')
  trades() { return this.service.trades(); }

  @Public()
  @Post()
  @UseGuards(CompanyInterestRateLimitGuard)
  submit(@Body() body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Objet JSON requis');
    return this.service.submit(body as Record<string, unknown>);
  }

  @Public()
  @Post('withdraw')
  @UseGuards(CompanyInterestRateLimitGuard)
  withdraw(@Body() body: { token?: unknown }) { return this.service.withdraw(body?.token); }

  @UseGuards(AdminGuard)
  @Get('admin')
  list() { return this.service.list(); }

  @UseGuards(AdminGuard)
  @Get('admin/retention')
  retention() { return this.service.retentionOverview(); }

  @UseGuards(AdminGuard)
  @Post('admin/:id/withdraw')
  withdrawByAdmin(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.withdrawByAdmin(id, user.id);
  }

  @UseGuards(AdminGuard)
  @Post('admin/:id/opportunities/:opportunityId/send')
  send(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string, @Body() body: { approved?: unknown; channel?: unknown }) {
    return this.service.send(id, opportunityId, user.id, body?.approved, body?.channel);
  }
}
