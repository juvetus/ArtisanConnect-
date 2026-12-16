import { Injectable } from '@nestjs/common';
import { CustomerRequestsService } from '../customer-requests/customer-requests.service.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';

export type DistributionAgentInput = {
  requestId: string;
  artisanIds?: string[];
};

@Injectable()
export class DistributionAgentService {
  constructor(
    private readonly customerRequests: CustomerRequestsService,
    private readonly executions: AgentExecutionsService,
  ) {}

  async distribute(input: DistributionAgentInput) {
    const result = await this.customerRequests.distributeForAgent(input.requestId, input.artisanIds);
    await this.executions.record({
      agent: 'distribution',
      trigger: 'admin',
      outcome: 'completed',
      automatic: false,
      requestId: input.requestId,
      details: { artisanCount: result.contactedArtisanIds.length },
    });
    return result;
  }
}
