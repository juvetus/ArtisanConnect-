import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { AgentExecutionsService } from './agent-executions.service.js';

describe('AgentExecutionsService', () => {
  it('calculates the 30-day autonomous completion rate from recorded executions', async () => {
    const executions = {
      create: vi.fn((value) => value),
      save: vi.fn(),
      find: vi.fn().mockResolvedValue([
        { agent: 'qualification', automatic: true, outcome: 'completed' },
        { agent: 'qualification', automatic: false, outcome: 'completed' },
        { agent: 'qualification', automatic: true, outcome: 'needs_information' },
      ]),
      findOne: vi.fn(),
    };
    const service = new AgentExecutionsService(
      new ConfigService({ AGENT_AUTOMATION_MODE: 'auto' }),
      executions as never,
    );

    await expect(service.metrics()).resolves.toMatchObject({
      automationMode: 'auto',
      agents: [{
        agent: 'qualification',
        runs: 3,
        automatic: 2,
        automaticCompleted: 1,
        completed: 2,
        reviewRequired: 1,
        autonomousRate: 33,
      }],
    });
  });

  it('checks whether an agent has recently processed a request', async () => {
    const executions = {
      create: vi.fn((value) => value),
      save: vi.fn(),
      find: vi.fn(),
      findOne: vi.fn().mockResolvedValue({ id: 'run-1' }),
    };
    const service = new AgentExecutionsService(new ConfigService(), executions as never);
    const since = new Date();

    await expect(service.hasRecent('follow-up', 'request-1', 'scheduler', since)).resolves.toBe(true);
    expect(executions.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ agent: 'follow-up', requestId: 'request-1', trigger: 'scheduler' }),
    }));
  });
});
