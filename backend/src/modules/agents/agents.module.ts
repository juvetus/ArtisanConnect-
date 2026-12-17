import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CustomerRequestsModule } from '../customer-requests/customer-requests.module.js';
import { AgentExecutionsModule } from '../agent-executions/agent-executions.module.js';
import { OpportunitiesModule } from '../opportunities/opportunities.module.js';
import { AgentsController } from './agents.controller.js';
import { DistributionAgentService } from './distribution-agent.service.js';
import { FollowUpAgentService } from './follow-up-agent.service.js';
import { QualificationAgentService } from './qualification-agent.service.js';
import { ProspectingAgentService } from './prospecting-agent.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ArtisanSourceLead, CompanyProspect]), CustomerRequestsModule, AgentExecutionsModule, OpportunitiesModule],
  controllers: [AgentsController],
  providers: [QualificationAgentService, DistributionAgentService, FollowUpAgentService, ProspectingAgentService],
  exports: [QualificationAgentService, DistributionAgentService, FollowUpAgentService],
})
export class AgentsModule {}
