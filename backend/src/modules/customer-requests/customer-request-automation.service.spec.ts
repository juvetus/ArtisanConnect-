import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { CustomerRequestAutomationService } from './customer-request-automation.service.js';

describe('CustomerRequestAutomationService', () => {
  it('records recommendations without sending while shadow mode is active', async () => {
    const requests = {
      processAutomaticFollowUps: vi.fn().mockResolvedValue({
        eligibleRequests: 2,
        notifiedRequests: 0,
        notifiedArtisans: 0,
        failedNotifications: 0,
        actions: [
          { requestId: 'request-1', eligibleArtisans: 2, notifiedArtisans: 0, failedNotifications: 0 },
          { requestId: 'request-2', eligibleArtisans: 1, notifiedArtisans: 0, failedNotifications: 0 },
        ],
      }),
    };
    const executions = {
      record: vi.fn().mockResolvedValue(undefined),
      hasRecent: vi.fn().mockResolvedValue(false),
    };
    const service = new CustomerRequestAutomationService(
      new ConfigService({ AGENT_AUTOMATION_MODE: 'shadow' }),
      requests as never,
      executions as never,
    );

    await service.runAutomaticFollowUps();

    expect(requests.processAutomaticFollowUps).toHaveBeenCalledWith(false);
    expect(executions.record).toHaveBeenCalledTimes(2);
    expect(executions.record).toHaveBeenCalledWith(expect.objectContaining({
      agent: 'follow-up',
      outcome: 'review_required',
      automatic: false,
      requestId: 'request-1',
      details: expect.objectContaining({ mode: 'shadow', eligibleArtisans: 2 }),
    }));
  });

  it('runs scheduled reminders and records completed automatic actions in auto mode', async () => {
    const requests = {
      processAutomaticFollowUps: vi.fn().mockResolvedValue({
        eligibleRequests: 1,
        notifiedRequests: 1,
        notifiedArtisans: 3,
        failedNotifications: 0,
        actions: [{ requestId: 'request-1', eligibleArtisans: 3, notifiedArtisans: 3, failedNotifications: 0 }],
      }),
    };
    const executions = {
      record: vi.fn().mockResolvedValue(undefined),
      hasRecent: vi.fn().mockResolvedValue(false),
    };
    const service = new CustomerRequestAutomationService(
      new ConfigService({ AGENT_AUTOMATION_MODE: 'auto' }),
      requests as never,
      executions as never,
    );

    await service.runAutomaticFollowUps();

    expect(requests.processAutomaticFollowUps).toHaveBeenCalledWith(true);
    expect(executions.record).toHaveBeenCalledWith(expect.objectContaining({
      agent: 'follow-up',
      outcome: 'completed',
      automatic: true,
      requestId: 'request-1',
      details: expect.objectContaining({ notifiedArtisans: 3 }),
    }));
  });

  it('does not record empty scheduler runs', async () => {
    const requests = {
      processAutomaticFollowUps: vi.fn().mockResolvedValue({
        eligibleRequests: 0,
        notifiedRequests: 0,
        notifiedArtisans: 0,
        failedNotifications: 0,
        actions: [],
      }),
    };
    const executions = { record: vi.fn(), hasRecent: vi.fn() };
    const service = new CustomerRequestAutomationService(new ConfigService(), requests as never, executions as never);

    await service.runAutomaticFollowUps();

    expect(executions.record).not.toHaveBeenCalled();
  });
});
