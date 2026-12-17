import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { ArtisanProspectsService, type SubmitArtisanProspectInput } from './artisan-prospects.service.js';
import { ArtisanSourceLeadsService } from './artisan-source-leads.service.js';

@Controller('artisan-prospects')
export class ArtisanProspectsController {
  constructor(private readonly prospects: ArtisanProspectsService, private readonly sources: ArtisanSourceLeadsService) {}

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
  @Get('admin/sources')
  listSources() { return this.sources.list(); }

  @UseGuards(AdminGuard)
  @Post('admin/sources/import')
  importSource(@CurrentUser() user: AuthUser, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || !('approved' in input) || input.approved !== true || !('source' in input) || (input.source !== 'sigemib' && input.source !== 'minpmeesa')) {
      throw new BadRequestException('Source et confirmation de l’autorisation requises');
    }
    return this.sources.import(input.source, user.id);
  }

  @UseGuards(AdminGuard)
  @Post('admin/sources/:id/contacts/clear')
  clearSourceContacts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sources.clearContacts(id, user.id);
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
