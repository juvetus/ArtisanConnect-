import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { DistributionAgentService, type DistributionAgentInput } from './distribution-agent.service.js';
import { FollowUpAgentService, type FollowUpAgentInput } from './follow-up-agent.service.js';
import { QualificationAgentService, type QualificationAgentInput } from './qualification-agent.service.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';

@Controller('agents')
export class AgentsController {
  constructor(
    private readonly qualificationAgent: QualificationAgentService,
    private readonly distributionAgent: DistributionAgentService,
    private readonly followUpAgent: FollowUpAgentService,
    private readonly executions: AgentExecutionsService,
  ) {}

  @Post('qualification')
  qualify(@CurrentUser() user: AuthUser, @Body() input: QualificationAgentInput) {
    return this.qualificationAgent.qualify(user.id, input);
  }

  @UseGuards(AdminGuard)
  @Post('distribution')
  distribute(@Body() input: DistributionAgentInput) {
    return this.distributionAgent.distribute(input);
  }

  @UseGuards(AdminGuard)
  @Get('metrics')
  metrics() {
    return this.executions.metrics();
  }

  @Post('follow-up')
  followUp(@CurrentUser() user: AuthUser, @Body() input: FollowUpAgentInput) {
    return this.followUpAgent.followUp(user.id, input);
  }
}
