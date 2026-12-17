import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CompanyProspectsService } from './company-prospects.service.js';
import { CcimaImportService } from './ccima-import.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-prospects')
export class CompanyProspectsController {
  constructor(private readonly prospects: CompanyProspectsService, private readonly ccima: CcimaImportService) {}

  @Get()
  list() { return this.prospects.list(); }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return this.prospects.create(user.id, input as Record<string, unknown>);
  }

  @Post('duplicates/check')
  duplicates(@Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return this.prospects.findDuplicates(input as Record<string, unknown>);
  }

  @Post('ccima/import')
  importCcima(@CurrentUser() user: AuthUser, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || !('approved' in input) || input.approved !== true) throw new BadRequestException('Confirmation de l’autorisation requise');
    return this.ccima.import(user.id);
  }

  @Post(':id/contacts/clear')
  clearContacts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.prospects.clearImportedContacts(id, user.id);
  }

  @Post(':id/review')
  review(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    const body = input as Record<string, unknown>;
    return this.prospects.review(id, user.id, body.status, body.revision);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
    return this.prospects.update(id, user.id, input as Record<string, unknown>);
  }

  @Get(':id/revisions')
  revisions(@Param('id', ParseUUIDPipe) id: string) { return this.prospects.revisions(id); }

  @Get(':id/matches')
  matches(@Param('id', ParseUUIDPipe) id: string) { return this.prospects.matches(id); }
}
