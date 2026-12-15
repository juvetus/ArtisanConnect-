import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanFormalization, InstitutionalProgram, InstitutionalResource, Listing, Order, PartnershipRequest, ProgramApplication, Service, Shop, User } from '../../entities/index.js';
import { InstitutionsController } from './institutions.controller.js';
import { InstitutionsService } from './institutions.service.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReportsModule } from '../reports/reports.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, Listing, Order, InstitutionalResource, InstitutionalProgram, ArtisanFormalization, ProgramApplication, Shop, Service, PartnershipRequest]), NotificationsModule, ReportsModule],
  controllers: [InstitutionsController],
  providers: [InstitutionsService],
  exports: [InstitutionsService],
})
export class InstitutionsModule {}