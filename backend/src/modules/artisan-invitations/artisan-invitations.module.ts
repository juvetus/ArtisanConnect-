import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanInvitation } from '../../entities/artisan-invitation.entity.js';
import { EmailModule } from '../email/email.module.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { UsersModule } from '../users/users.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { ArtisanInvitationsController } from './artisan-invitations.controller.js';
import { ArtisanInvitationsService } from './artisan-invitations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ArtisanInvitation]), UsersModule, EmailModule, WhatsAppModule],
  controllers: [ArtisanInvitationsController],
  providers: [ArtisanInvitationsService, AdminGuard],
  exports: [ArtisanInvitationsService],
})
export class ArtisanInvitationsModule {}
