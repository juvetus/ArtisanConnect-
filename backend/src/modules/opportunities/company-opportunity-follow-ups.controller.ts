import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CompanyOpportunityFollowUpsService } from './company-opportunity-follow-ups.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-prospects/:prospectId/follow-ups')
export class CompanyOpportunityFollowUpsController {
  constructor(private readonly followUps: CompanyOpportunityFollowUpsService) {}

  @Get()
  list(@Param('prospectId', ParseUUIDPipe) prospectId: string) {
    return this.followUps.list(prospectId);
  }

  @Post('notices/:opportunityId')
  create(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('opportunityId', ParseUUIDPipe) opportunityId: string) {
    return this.followUps.create(prospectId, opportunityId, user.id);
  }

  @Post(':followUpId/events')
  addEvent(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('followUpId', ParseUUIDPipe) followUpId: string, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return this.followUps.addEvent(prospectId, followUpId, user.id, input as Record<string, unknown>);
  }
}
