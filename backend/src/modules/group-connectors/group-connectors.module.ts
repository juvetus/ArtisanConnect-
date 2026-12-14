import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExternalGroupConnector } from '../../entities/external-group-connector.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { GroupConnectorsController } from './group-connectors.controller.js';
import { GroupConnectorsService } from './group-connectors.service.js';
import { MetaGroupAdapter } from './meta-group-adapter.js';
import { WhatsAppGroupAdapter } from './whatsapp-group-adapter.js';
import { LinkedInOrganizationAdapter } from './linkedin-organization-adapter.js';
import { GoogleGroupAdapter } from './google-group-adapter.js';

@Module({
  imports: [TypeOrmModule.forFeature([ExternalGroupConnector, ExternalGroupProposal])],
  controllers: [GroupConnectorsController],
  providers: [GroupConnectorsService, MetaGroupAdapter, WhatsAppGroupAdapter, LinkedInOrganizationAdapter, GoogleGroupAdapter],
  exports: [GroupConnectorsService],
})
export class GroupConnectorsModule {}
