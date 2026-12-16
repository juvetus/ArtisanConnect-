import { Module } from '@nestjs/common';
import { CustomerRequestsModule } from '../customer-requests/customer-requests.module.js';
import { AgentExecutionsModule } from '../agent-executions/agent-executions.module.js';
import { AgentsController } from './agents.controller.js';
import { DistributionAgentService } from './distribution-agent.service.js';
import { FollowUpAgentService } from './follow-up-agent.service.js';
import { QualificationAgentService } from './qualification-agent.service.js';

@Module({
  imports: [CustomerRequestsModule, AgentExecutionsModule],
  controllers: [AgentsController],
  providers: [QualificationAgentService, DistributionAgentService, FollowUpAgentService],
  exports: [QualificationAgentService, DistributionAgentService, FollowUpAgentService],
})
export class AgentsModule {}
