import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CompanyAccountsService } from './company-accounts.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-prospects/:prospectId/accounts')
export class CompanyAccountsController {
  constructor(private readonly accounts: CompanyAccountsService) {}

  @Get()
  list(@Param('prospectId', ParseUUIDPipe) prospectId: string) { return this.accounts.list(prospectId); }

  @Get('candidates')
  search(@Param('prospectId', ParseUUIDPipe) prospectId: string, @Query('q') query: string) {
    return this.accounts.search(prospectId, query);
  }

  @Post(':userId')
  link(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return this.accounts.link(prospectId, userId, user.id, input as Record<string, unknown>);
  }

  @Post('links/:linkId/revoke')
  revoke(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('linkId', ParseUUIDPipe) linkId: string, @Body('reason') reason: unknown) {
    return this.accounts.revoke(prospectId, linkId, user.id, reason);
  }
}
