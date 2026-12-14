import { BadRequestException, Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { GroupConnectorsService, type GroupConnectorConfigInput } from './group-connectors.service.js';
import type { ExternalGroupPlatform } from '../../entities/external-group-connector.entity.js';

@Controller('admin/group-connectors')
@UseGuards(AdminGuard)
export class GroupConnectorsController {
  constructor(private readonly service: GroupConnectorsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Patch(':platform/config')
  configure(@Param('platform') platform: ExternalGroupPlatform, @Body() input: GroupConnectorConfigInput) {
    if (typeof input.enabled !== 'boolean' || !Array.isArray(input.keywords)) {
      throw new BadRequestException('Configuration du connecteur invalide');
    }
    return this.service.configure(platform, input);
  }

  @Post(':platform/search')
  search(@Param('platform') platform: ExternalGroupPlatform) {
    return this.service.search(platform);
  }

  @Post('proposals/:id/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { decision: 'approve' | 'reject'; notes?: string },
  ) {
    if (!['approve', 'reject'].includes(body.decision)) throw new BadRequestException('Décision invalide');
    return this.service.reviewProposal(id, user.id, body.decision, body.notes);
  }

  @Post('proposals/:id/prepare-request')
  prepareRequest(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body('message') message: string,
  ) {
    return this.service.prepareRequest(id, user.id, message);
  }

  @Post('proposals/:id/mark-request-sent')
  markRequestSent(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markRequestSent(id, user.id);
  }

  @Post('proposals/:id/send-request')
  sendRequest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.sendRequest(id, user.id);
  }
}
