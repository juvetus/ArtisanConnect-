import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { OpportunityDisclosuresService } from './opportunity-disclosures.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/agreements/:agreementId/disclosures')
export class OpportunityDisclosuresController {
  constructor(private readonly disclosures: OpportunityDisclosuresService) {}

  @Get()
  list(@Param('agreementId', ParseUUIDPipe) agreementId: string) {
    return this.disclosures.list(agreementId);
  }

  @Get('recipients')
  searchRecipients(@Param('agreementId', ParseUUIDPipe) agreementId: string, @Query('q') query: string) {
    return this.disclosures.searchRecipients(agreementId, query);
  }

  @Post(':opportunityId/recipients/:recipientId')
  create(
    @CurrentUser() user: AuthUser,
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('recipientId', ParseUUIDPipe) recipientId: string,
  ) {
    return this.disclosures.create(agreementId, opportunityId, recipientId, user.id);
  }

  @Post(':disclosureId/revoke')
  revoke(
    @CurrentUser() user: AuthUser,
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @Param('disclosureId', ParseUUIDPipe) disclosureId: string,
    @Body('reason') reason: unknown,
  ) {
    return this.disclosures.revoke(agreementId, disclosureId, user.id, reason);
  }
}
