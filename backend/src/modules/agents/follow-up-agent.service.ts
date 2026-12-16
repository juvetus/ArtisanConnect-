import { BadRequestException, Injectable } from '@nestjs/common';
import { CustomerRequestsService } from '../customer-requests/customer-requests.service.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';

export type FollowUpAgentInput = {
  requestId: string;
  action: 'mark-delivered' | 'complete';
};

@Injectable()
export class FollowUpAgentService {
  constructor(
    private readonly customerRequests: CustomerRequestsService,
    private readonly executions: AgentExecutionsService,
  ) {}

  async followUp(userId: string, input: FollowUpAgentInput) {
    if (input.action === 'mark-delivered') {
      const request = await this.customerRequests.markDelivered(userId, input.requestId);
      await this.executions.record({
        agent: 'follow-up',
        trigger: 'artisan',
        outcome: 'completed',
        automatic: false,
        requestId: input.requestId,
        details: { action: input.action },
      });
      return {
        status: 'delivered' as const,
        request,
        nextAction: 'invite-review' as const,
        message: 'Le chantier est marqué comme terminé. Vous pouvez inviter le client à laisser un avis.',
      };
    }
    if (input.action === 'complete') {
      const request = await this.customerRequests.complete(userId, input.requestId);
      await this.executions.record({
        agent: 'follow-up',
        trigger: 'client',
        outcome: 'completed',
        automatic: false,
        requestId: input.requestId,
        details: { action: input.action },
      });
      return {
        status: 'completed' as const,
        request,
        message: 'La demande a été clôturée.',
      };
    }
    throw new BadRequestException('Action de suivi inconnue');
  }
}
