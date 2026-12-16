import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CompanyAccountsService } from './company-accounts.service.js';
import { CompanyFollowedOpportunitiesService } from './company-followed-opportunities.service.js';

@Controller('opportunities/company')
export class CompanyProfileController {
  constructor(private readonly accounts: CompanyAccountsService, private readonly followed: CompanyFollowedOpportunitiesService) {}

  @Get('companies')
  companies(@CurrentUser() user: AuthUser) {
    return this.accounts.myCompanies(user.id);
  }

  @Get('follow-ups')
  followUps(@CurrentUser() user: AuthUser) {
    return this.followed.list(user.id);
  }

  @Post('companies/:prospectId/follow-ups/:opportunityId')
  follow(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('opportunityId', ParseUUIDPipe) opportunityId: string) {
    return this.followed.follow(user.id, prospectId, opportunityId);
  }

  @Post('companies/:prospectId/follow-ups/:opportunityId/declarations')
  declare(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('opportunityId', ParseUUIDPipe) opportunityId: string, @Body() input: Record<string, unknown>) {
    return this.followed.declare(user.id, prospectId, opportunityId, input);
  }
}
