import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { AgentExecution, type AgentExecutionKey, type AgentExecutionOutcome } from '../../entities/agent-execution.entity.js';

export type RecordAgentExecutionInput = {
  agent: AgentExecutionKey;
  trigger: AgentExecution['trigger'];
  outcome: AgentExecutionOutcome;
  confidence?: number;
  automatic: boolean;
  requestId?: string;
  details?: Record<string, number | string | boolean>;
};

@Injectable()
export class AgentExecutionsService {
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(AgentExecution) private readonly executions: Repository<AgentExecution>,
  ) {}

  async record(input: RecordAgentExecutionInput) {
    return this.executions.save(this.executions.create({
      ...input,
      confidence: input.confidence ?? null,
      requestId: input.requestId ?? null,
      details: input.details ?? {},
    }));
  }

  async hasRecent(agent: AgentExecutionKey, requestId: string, trigger: AgentExecution['trigger'], since: Date) {
    return Boolean(await this.executions.findOne({
      where: { agent, requestId, trigger, createdAt: MoreThanOrEqual(since) },
      select: { id: true },
    }));
  }

  async metrics() {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const executions = await this.executions.find({ where: { createdAt: MoreThanOrEqual(since) } });
    const totals = new Map<string, { runs: number; automatic: number; automaticCompleted: number; completed: number; reviewRequired: number }>();
    for (const execution of executions) {
      const current = totals.get(execution.agent) ?? { runs: 0, automatic: 0, automaticCompleted: 0, completed: 0, reviewRequired: 0 };
      current.runs += 1;
      if (execution.automatic) current.automatic += 1;
      if (execution.outcome === 'completed') current.completed += 1;
      if (execution.automatic && execution.outcome === 'completed') current.automaticCompleted += 1;
      if (execution.outcome === 'review_required' || execution.outcome === 'needs_information' || execution.outcome === 'no_match') {
        current.reviewRequired += 1;
      }
      totals.set(execution.agent, current);
    }
    return {
      since,
      automationMode: this.config.get<string>('AGENT_AUTOMATION_MODE', 'shadow'),
      agents: [...totals.entries()].map(([agent, counts]) => ({
        agent,
        ...counts,
        autonomousRate: counts.runs ? Math.round((counts.automaticCompleted / counts.runs) * 100) : 0,
      })),
    };
  }
}
