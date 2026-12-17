import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ProspectingWhatsAppService } from './prospecting-whatsapp.service.js';

@UseGuards(AdminGuard)
@Controller('admin/prospecting-whatsapp')
export class ProspectingWhatsAppController {
  constructor(private readonly prospecting: ProspectingWhatsAppService) {}

  @Get()
  list(@Query('status') status = 'pending', @Query('skip') skip = '0') {
    if (status !== 'pending' && status !== 'closed') throw new BadRequestException('Statut invalide');
    const offset = Number(skip);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw new BadRequestException('Pagination invalide');
    return this.prospecting.list(status, offset);
  }

  @Post(':id/associate')
  associate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || !('leadId' in input) || typeof input.leadId !== 'string' || !isUUID(input.leadId)) throw new BadRequestException('Fiche requise');
    return this.prospecting.associate(id, input.leadId, user.id);
  }

  @Post(':id/close')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.prospecting.close(id, user.id);
  }

  @Post(':id/reply')
  reply(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Body() input: unknown) {
    return this.prospecting.reply(id, user.id, input);
  }
}
