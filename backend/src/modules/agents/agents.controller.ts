import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { DistributionAgentService, type DistributionAgentInput } from './distribution-agent.service.js';
import { FollowUpAgentService, type FollowUpAgentInput } from './follow-up-agent.service.js';
import { QualificationAgentService, type QualificationAgentInput } from './qualification-agent.service.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';
import { ProspectingAgentService } from './prospecting-agent.service.js';

@Controller('agents')
export class AgentsController {
  constructor(
    private readonly qualificationAgent: QualificationAgentService,
    private readonly distributionAgent: DistributionAgentService,
    private readonly followUpAgent: FollowUpAgentService,
    private readonly executions: AgentExecutionsService,
    private readonly prospecting: ProspectingAgentService,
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

  @UseGuards(AdminGuard)
  @Post('prospecting/:kind/:id')
  analyzeProspect(@Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) {
    if (kind !== 'company' && kind !== 'artisan') throw new BadRequestException('Type de prospect invalide');
    return this.prospecting.analyze(kind, id);
  }

  @Post('follow-up')
  followUp(@CurrentUser() user: AuthUser, @Body() input: FollowUpAgentInput) {
    return this.followUpAgent.followUp(user.id, input);
  }
}
