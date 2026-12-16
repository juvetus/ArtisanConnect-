import { BadRequestException, Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { ArtisanProspectsService, type SubmitArtisanProspectInput } from './artisan-prospects.service.js';

@Controller('artisan-prospects')
export class ArtisanProspectsController {
  constructor(private readonly prospects: ArtisanProspectsService) {}

  @Public()
  @Post()
  submit(@Body() input: SubmitArtisanProspectInput) {
    return this.prospects.submit(input);
  }

  @UseGuards(AdminGuard)
  @Get('admin')
  list() {
    return this.prospects.list();
  }

  @UseGuards(AdminGuard)
  @Post('admin/:id/decision')
  decide(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { decision: 'invite' | 'reject' },
  ) {
    if (!['invite', 'reject'].includes(body.decision)) {
      throw new BadRequestException('Décision de candidature invalide.');
    }
    return this.prospects.decide(id, user.id, body.decision);
  }
}
