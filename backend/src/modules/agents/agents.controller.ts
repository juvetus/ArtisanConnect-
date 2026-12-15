import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { DistributionAgentService, type DistributionAgentInput } from './distribution-agent.service.js';
import { FollowUpAgentService, type FollowUpAgentInput } from './follow-up-agent.service.js';
import { QualificationAgentService, type QualificationAgentInput } from './qualification-agent.service.js';

@Controller('agents')
export class AgentsController {
  constructor(
    private readonly qualificationAgent: QualificationAgentService,
    private readonly distributionAgent: DistributionAgentService,
    private readonly followUpAgent: FollowUpAgentService,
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

  @Post('follow-up')
  followUp(@CurrentUser() user: AuthUser, @Body() input: FollowUpAgentInput) {
    return this.followUpAgent.followUp(user.id, input);
  }
}
