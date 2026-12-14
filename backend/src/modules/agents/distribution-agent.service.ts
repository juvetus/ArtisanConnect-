import { Injectable } from '@nestjs/common';
import { CustomerRequestsService } from '../customer-requests/customer-requests.service.js';

export type DistributionAgentInput = {
  requestId: string;
  artisanIds?: string[];
};

@Injectable()
export class DistributionAgentService {
  constructor(private readonly customerRequests: CustomerRequestsService) {}

  distribute(input: DistributionAgentInput) {
    return this.customerRequests.distributeForAgent(input.requestId, input.artisanIds);
  }
}
