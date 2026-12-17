import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CompanyRegistryService } from './company-registry.service.js';

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-registry')
export class CompanyRegistryController {
  constructor(private readonly registry: CompanyRegistryService) {}

  @Post('search/:prospectId')
  search(@Param('prospectId', ParseUUIDPipe) prospectId: string) { return this.registry.search(prospectId); }

  @Post('profile')
  profile(@Body() body: { id?: unknown; approved?: unknown }) { return this.registry.profile(body?.id, body?.approved); }

  @Post('result')
  result(@Body() body: { requestId?: unknown }) { return this.registry.profileResult(body?.requestId); }
}
