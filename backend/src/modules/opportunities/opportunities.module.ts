import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OPPORTUNITY_ENTITIES } from '../../entities/opportunity.entity.js';
import { EmailModule } from '../email/email.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { OpportunitiesController } from './opportunities.controller.js';
import { OpportunitiesService } from './opportunities.service.js';
import { OpportunityAlertsService } from './opportunity-alerts.service.js';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';
import { CompanyProspectsController } from './company-prospects.controller.js';
import { CompanyProspectsService } from './company-prospects.service.js';
import { CompanyAgreement } from '../../entities/company-agreement.entity.js';
import { CompanyAgreementsController } from './company-agreements.controller.js';
import { CompanyAgreementsService } from './company-agreements.service.js';
import { OpportunityDisclosure } from '../../entities/opportunity-disclosure.entity.js';
import { OpportunityDisclosuresController } from './opportunity-disclosures.controller.js';
import { OpportunityDisclosuresService } from './opportunity-disclosures.service.js';
import { CompanyAccountLink } from '../../entities/company-account-link.entity.js';
import { CompanyAccountsController } from './company-accounts.controller.js';
import { CompanyAccountsService } from './company-accounts.service.js';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../../entities/company-opportunity-follow-up.entity.js';
import { CompanyOpportunityFollowUpsService } from './company-opportunity-follow-ups.service.js';
import { CompanyOpportunityFollowUpsController } from './company-opportunity-follow-ups.controller.js';
import { CompanyProfileController } from './company-profile.controller.js';
import { CompanyFollowedOpportunitiesService } from './company-followed-opportunities.service.js';
import { OpportunityContract } from '../../entities/opportunity-contract.entity.js';
import { OpportunityCommission } from '../../entities/opportunity-commission.entity.js';
import { OpportunityContractsAdminController, OpportunityContractsController } from './opportunity-contracts.controller.js';
import { OpportunityContractsService } from './opportunity-contracts.service.js';
import { CompanyInterest, CompanyInterestDelivery } from '../../entities/company-interest.entity.js';
import { CompanyInterestController } from './company-interest.controller.js';
import { CompanyInterestService } from './company-interest.service.js';
import { CompanyInterestRateLimitGuard } from './company-interest-rate-limit.guard.js';
import { CompanyRegistryController } from './company-registry.controller.js';
import { CompanyRegistryService } from './company-registry.service.js';
import { CcimaImportService } from './ccima-import.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([...OPPORTUNITY_ENTITIES, CompanyProspect, CompanyAgreement, OpportunityDisclosure, CompanyAccountLink, CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent, OpportunityContract, OpportunityCommission, CompanyInterest, CompanyInterestDelivery]), EmailModule, WhatsAppModule],
  controllers: [CompanyRegistryController, CompanyInterestController, OpportunityContractsAdminController, OpportunityContractsController, CompanyProfileController, CompanyOpportunityFollowUpsController, CompanyAccountsController, OpportunityDisclosuresController, CompanyAgreementsController, CompanyProspectsController, OpportunitiesController],
  providers: [CcimaImportService, CompanyRegistryService, CompanyInterestRateLimitGuard, CompanyInterestService, OpportunityContractsService, CompanyFollowedOpportunitiesService, CompanyOpportunityFollowUpsService, OpportunitiesService, OpportunityAlertsService, CompanyProspectsService, CompanyAgreementsService, OpportunityDisclosuresService, CompanyAccountsService],
  exports: [CompanyProspectsService],
})
export class OpportunitiesModule {}
