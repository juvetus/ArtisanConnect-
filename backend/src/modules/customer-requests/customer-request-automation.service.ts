import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';
import { CustomerRequestsService } from './customer-requests.service.js';

@Injectable()
export class CustomerRequestAutomationService {
  constructor(
    private readonly config: ConfigService,
    private readonly requests: CustomerRequestsService,
    private readonly executions: AgentExecutionsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR, { timeZone: 'Africa/Douala' })
  async runAutomaticFollowUps() {
    const mode = this.config.get<string>('AGENT_AUTOMATION_MODE', 'shadow');
    if (mode !== 'shadow' && mode !== 'auto') {
      throw new Error('AGENT_AUTOMATION_MODE doit être shadow ou auto.');
    }
    const result = await this.requests.processAutomaticFollowUps(mode === 'auto');
    if (!result.eligibleRequests) return result;

    for (const action of result.actions) {
      if (mode === 'shadow' && await this.executions.hasRecent(
        'follow-up',
        action.requestId,
        'scheduler',
        new Date(Date.now() - 24 * 60 * 60 * 1000),
      )) continue;
      await this.executions.record({
        agent: 'follow-up',
        trigger: 'scheduler',
        outcome: mode === 'shadow'
          ? 'review_required'
          : action.failedNotifications && !action.notifiedArtisans ? 'failed'
            : action.notifiedArtisans ? 'completed' : 'review_required',
        confidence: 100,
        automatic: mode === 'auto' && action.notifiedArtisans > 0,
        requestId: action.requestId,
        details: {
          mode,
          eligibleArtisans: action.eligibleArtisans,
          notifiedArtisans: action.notifiedArtisans,
          failedNotifications: action.failedNotifications,
        },
      });
    }
    return result;
  }
}
