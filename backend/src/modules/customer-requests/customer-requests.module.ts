import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerRequest, Listing, Service, ServiceReview, Shop, User } from '../../entities/index.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { MomoModule } from '../momo/momo.module.js';
import { AgentExecutionsModule } from '../agent-executions/agent-executions.module.js';
import { CustomerRequestsController } from './customer-requests.controller.js';
import { CustomerRequestsService } from './customer-requests.service.js';
import { CustomerRequestAutomationService } from './customer-request-automation.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([CustomerRequest, User, Listing, Service, ServiceReview, Shop]), NotificationsModule, StorageModule, SubscriptionsModule, MomoModule, AgentExecutionsModule],
  controllers: [CustomerRequestsController],
  providers: [CustomerRequestsService, CustomerRequestAutomationService],
  exports: [CustomerRequestsService],
})
export class CustomerRequestsModule {}
