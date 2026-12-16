import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { Public } from '../auth/public.decorator.js';
import { ArtisanInvitationsService, type CreateArtisanInvitationInput } from './artisan-invitations.service.js';

@Controller('artisan-invitations')
export class ArtisanInvitationsController {
  constructor(private readonly invitations: ArtisanInvitationsService) {}

  @Public()
  @Post('preview')
  preview(@Body('token') token: string) {
    return this.invitations.preview(token);
  }

  @UseGuards(AdminGuard)
  @Post('admin')
  create(@CurrentUser() user: AuthUser, @Body() input: CreateArtisanInvitationInput) {
    return this.invitations.create(input, user.id);
  }
}
