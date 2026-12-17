import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanProspect } from '../../entities/artisan-prospect.entity.js';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { ArtisanInvitationsModule } from '../artisan-invitations/artisan-invitations.module.js';
import { ArtisanProspectsController } from './artisan-prospects.controller.js';
import { ArtisanProspectsService } from './artisan-prospects.service.js';
import { ArtisanSourceLeadsService } from './artisan-source-leads.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ArtisanProspect, ArtisanSourceLead, ExternalGroupProposal]), ArtisanInvitationsModule],
  controllers: [ArtisanProspectsController],
  providers: [ArtisanProspectsService, ArtisanSourceLeadsService, AdminGuard],
})
export class ArtisanProspectsModule {}
