import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { ArtisanProspect } from '../../entities/artisan-prospect.entity.js';
import { CompanyInterest } from '../../entities/company-interest.entity.js';
import { Opportunity } from '../../entities/opportunity.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { CustomerRequestsModule } from '../customer-requests/customer-requests.module.js';
import { AgentExecutionsModule } from '../agent-executions/agent-executions.module.js';
import { OpportunitiesModule } from '../opportunities/opportunities.module.js';
import { AgentsController } from './agents.controller.js';
import { DistributionAgentService } from './distribution-agent.service.js';
import { FollowUpAgentService } from './follow-up-agent.service.js';
import { QualificationAgentService } from './qualification-agent.service.js';
import { ProspectingAgentService } from './prospecting-agent.service.js';
import { AdminAdvisorController } from './admin-advisor.controller.js';
import { AdminAdvisorService } from './admin-advisor.service.js';
import { ProspectingGmailService } from './prospecting-gmail.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ArtisanSourceLead, ArtisanProspect, CompanyProspect, CompanyInterest, Opportunity, ProspectingWhatsAppMessage]), CustomerRequestsModule, AgentExecutionsModule, OpportunitiesModule],
  controllers: [AgentsController, AdminAdvisorController],
  providers: [QualificationAgentService, DistributionAgentService, FollowUpAgentService, ProspectingAgentService, AdminAdvisorService, ProspectingGmailService],
  exports: [QualificationAgentService, DistributionAgentService, FollowUpAgentService],
})
export class AgentsModule {}
