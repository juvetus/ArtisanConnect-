import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentExecution } from '../../entities/agent-execution.entity.js';
import { AgentExecutionsService } from './agent-executions.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([AgentExecution])],
  providers: [AgentExecutionsService],
  exports: [AgentExecutionsService],
})
export class AgentExecutionsModule {}
