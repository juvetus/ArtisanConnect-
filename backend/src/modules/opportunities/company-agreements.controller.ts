import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CompanyAgreementsService } from './company-agreements.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-prospects/:prospectId/agreements')
export class CompanyAgreementsController {
  constructor(private readonly agreements: CompanyAgreementsService) {}

  private payload(input: unknown): Record<string, unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return input as Record<string, unknown>;
  }

  @Get()
  list(@Param('prospectId', ParseUUIDPipe) prospectId: string) {
    return this.agreements.list(prospectId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Body() input: unknown) {
    return this.agreements.create(prospectId, user.id, this.payload(input));
  }

  @Post(':agreementId/revoke')
  revoke(
    @CurrentUser() user: AuthUser,
    @Param('prospectId', ParseUUIDPipe) prospectId: string,
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @Body() input: unknown,
  ) {
    return this.agreements.revoke(prospectId, agreementId, user.id, this.payload(input).reason);
  }
}
