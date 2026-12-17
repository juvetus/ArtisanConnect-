import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  User,
  Listing,
  Order,
  Payment,
  Review,
  Message,
  InstitutionalResource,
  InstitutionalProgram,
  ArtisanFormalization,
  Shop,
  Notification,
  Service,
  ServiceOrder,
  ServiceQuote,
  ServicePayment,
  ServiceReview,
  ServiceValidationHistory,
  ProgramApplication,
  Subscription,
  SubscriptionPlan,
  PromotionCode,
  PromotionRedemption,
  AiImageGeneration,
  Payout,
  CustomerRequest,
  Report,
  AnalyticsEvent,
  Invoice,
  ListingOffer,
  ExternalGroupConnector,
  ExternalGroupProposal,
  PartnershipRequest,
  ArtisanProspect,
  ArtisanSourceLead,
  AgentExecution,
  ProspectingWhatsAppMessage,
} from '../entities/index.js';
import { ListingOffers1760800000000 } from './migrations/1760800000000-listing-offers.js';
import { ListingOfferNegotiation1760900000000 } from './migrations/1760900000000-listing-offer-negotiation.js';
import { IwomipayTransactions1761000000000 } from './migrations/1761000000000-iwomipay-transactions.js';
import { PaymentCardMethod1761100000000 } from './migrations/1761100000000-payment-card-method.js';
import { ArtisanFormalizationProfile1761200000000 } from './migrations/1761200000000-artisan-formalization-profile.js';
import { OpportunityWatch1761300000000 } from './migrations/1761300000000-opportunity-watch.js';
import { OPPORTUNITY_ENTITIES } from '../entities/opportunity.entity.js';
import { ShopDistrict1761400000000 } from './migrations/1761400000000-shop-district.js';
import { UserGeography1761500000000 } from './migrations/1761500000000-user-geography.js';
import { SubscriptionPaymentStatus1761600000000 } from './migrations/1761600000000-subscription-payment-status.js';
import { ArtisanPartnerCommissions1761700000000 } from './migrations/1761700000000-artisan-partner-commissions.js';
import { ExternalGroupConnectors1761800000000 } from './migrations/1761800000000-external-group-connectors.js';
import { PartnershipRequests1761900000000 } from './migrations/1761900000000-partnership-requests.js';
import { PartnerCommissionRate1762000000000 } from './migrations/1762000000000-partner-commission-rate.js';
import { CustomerRequestDistrict1762100000000 } from './migrations/1762100000000-customer-request-district.js';
import { NotchPayTransactions1762200000000 } from './migrations/1762200000000-notchpay-transactions.js';
import { SubscriptionNotchPay1762300000000 } from './migrations/1762300000000-subscription-notchpay.js';
import { OpportunityCollectionQuality1762400000000 } from './migrations/1762400000000-opportunity-collection-quality.js';
import { OpportunityRecommendations1762500000000 } from './migrations/1762500000000-opportunity-recommendations.js';
import { OpportunityWhatsAppDelivery1762600000000 } from './migrations/1762600000000-opportunity-whatsapp-delivery.js';
import { CompanyProspect } from '../entities/company-prospect.entity.js';
import { CompanyProspects1762700000000 } from './migrations/1762700000000-company-prospects.js';
import { CompanyAgreement } from '../entities/company-agreement.entity.js';
import { CompanyAgreements1762800000000 } from './migrations/1762800000000-company-agreements.js';
import { OpportunityDisclosure } from '../entities/opportunity-disclosure.entity.js';
import { OpportunityDisclosures1762900000000 } from './migrations/1762900000000-opportunity-disclosures.js';
import { CompanyAccountLink } from '../entities/company-account-link.entity.js';
import { CompanyAccounts1763000000000 } from './migrations/1763000000000-company-accounts.js';
import { DisclosureCompanyLink1763100000000 } from './migrations/1763100000000-disclosure-company-link.js';
import { CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent } from '../entities/company-opportunity-follow-up.entity.js';
import { CompanyOpportunityFollowUps1763200000000 } from './migrations/1763200000000-company-opportunity-follow-ups.js';
import { CompanyProspectRevision } from '../entities/company-prospect-revision.entity.js';
import { CompanyProspectRevisions1763300000000 } from './migrations/1763300000000-company-prospect-revisions.js';
import { CompanyProspectSourceDate1763400000000 } from './migrations/1763400000000-company-prospect-source-date.js';
import { CompanyFollowUpDeclarations1763500000000 } from './migrations/1763500000000-company-follow-up-declarations.js';
import { CompanyConnectionDeclarations1763600000000 } from './migrations/1763600000000-company-connection-declarations.js';
import { OpportunityContract } from '../entities/opportunity-contract.entity.js';
import { OpportunityContracts1763700000000 } from './migrations/1763700000000-opportunity-contracts.js';
import { OpportunityContractCorrections1763800000000 } from './migrations/1763800000000-opportunity-contract-corrections.js';
import { OpportunityCommission } from '../entities/opportunity-commission.entity.js';
import { OpportunityCommissions1763900000000 } from './migrations/1763900000000-opportunity-commissions.js';
import { ArtisanInvitation } from '../entities/artisan-invitation.entity.js';
import { ArtisanInvitations1764000000000 } from './migrations/1764000000000-artisan-invitations.js';
import { ArtisanProspects1764100000000 } from './migrations/1764100000000-artisan-prospects.js';
import { AgentAutomation1764200000000 } from './migrations/1764200000000-agent-automation.js';
import { CompanyInterest, CompanyInterestDelivery } from '../entities/company-interest.entity.js';
import { CompanyInterestRateLimit } from '../entities/company-interest-rate-limit.entity.js';
import { CompanyInterest1764300000000 } from './migrations/1764300000000-company-interest.js';
import { TrainingVideo } from '../entities/training-video.entity.js';
import { TrainingVideos1764400000000 } from './migrations/1764400000000-training-videos.js';
import { CcimaCompanyImport1764500000000 } from './migrations/1764500000000-ccima-company-import.js';
import { ArtisanSourceLeads1764600000000 } from './migrations/1764600000000-artisan-source-leads.js';
import { ProspectingWhatsAppMessages1764700000000 } from './migrations/1764700000000-prospecting-whatsapp-messages.js';
import { PilotTrustFeatures1758200000000 } from './migrations/1758200000000-pilot-trust-features.js';
import { CustomerRequestStatuses1758300000000 } from './migrations/1758300000000-customer-request-statuses.js';
import { AnalyticsEvents1758400000000 } from './migrations/1758400000000-analytics-events.js';
import { ShopAvailability1758500000000 } from './migrations/1758500000000-shop-availability.js';
import { CustomerRequestAttachments1758600000000 } from './migrations/1758600000000-customer-request-attachments.js';
import { ListingSponsoring1758700000000 } from './migrations/1758700000000-listing-sponsoring.js';
import { UserAvatar1758800000000 } from './migrations/1758800000000-user-avatar.js';
import { ServiceVideos1758900000000 } from './migrations/1758900000000-service-videos.js';
import { InstitutionMedia1759000000000 } from './migrations/1759000000000-institution-media.js';
import { InstitutionPdfs1759100000000 } from './migrations/1759100000000-institution-pdfs.js';
import { QuoteDetails1759200000000 } from './migrations/1759200000000-quote-details.js';
import { ServiceExternalUrls1759300000000 } from './migrations/1759300000000-service-external-urls.js';
import { ListingAiImages1759400000000 } from './migrations/1759400000000-listing-ai-images.js';
import { PromotionCodes1759500000000 } from './migrations/1759500000000-promotion-codes.js';
import { PromotionRedemptions1759600000000 } from './migrations/1759600000000-promotion-redemptions.js';
import { PromotionMaxUses1759700000000 } from './migrations/1759700000000-promotion-max-uses.js';
import { AiImageGenerations1759800000000 } from './migrations/1759800000000-ai-image-generations.js';
import { PromotionPlanRestrictions1759900000000 } from './migrations/1759900000000-promotion-plan-restrictions.js';
import { ServiceSponsoring1760000000000 } from './migrations/1760000000000-service-sponsoring.js';
import { CustomerRequestPayments1760100000000 } from './migrations/1760100000000-customer-request-payments.js';
import { CustomerRequestAdminReplies1760200000000 } from './migrations/1760200000000-customer-request-admin-replies.js';
import { CatalogDemoFlags1760300000000 } from './migrations/1760300000000-catalog-demo-flags.js';
import { PilotFunnelProvenance1760400000000 } from './migrations/1760400000000-pilot-funnel-provenance.js';
import { Invoices1760500000000 } from './migrations/1760500000000-invoices.js';
import { CustomerRequestBusinessBrief1760600000000 } from './migrations/1760600000000-customer-request-business-brief.js';
import { ServicePriceNullable1760700000000 } from './migrations/1760700000000-service-price-nullable.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST', 'localhost'),
        port: configService.get('DB_PORT', 5432),
        username: configService.get('DB_USERNAME', 'artisan'),
        password: configService.get('DB_PASSWORD', 'artisan_password_dev'),
        database: configService.get('DB_DATABASE', 'artisan_connect'),
        entities: [User, Listing, Order, Payment, Review, Message, InstitutionalResource, InstitutionalProgram, ArtisanFormalization, Shop, Notification, Service, ServiceOrder, ServiceQuote, ServicePayment, ServiceReview, ServiceValidationHistory, ProgramApplication, Subscription, SubscriptionPlan, PromotionCode, PromotionRedemption, AiImageGeneration, Payout, CustomerRequest, Report, AnalyticsEvent, Invoice, ListingOffer, ExternalGroupConnector, ExternalGroupProposal, PartnershipRequest, CompanyProspect, CompanyAgreement, OpportunityDisclosure, CompanyAccountLink, CompanyOpportunityFollowUp, CompanyOpportunityFollowUpEvent, CompanyProspectRevision, OpportunityContract, OpportunityCommission, ArtisanInvitation, ArtisanProspect, ArtisanSourceLead, AgentExecution, CompanyInterest, CompanyInterestDelivery, CompanyInterestRateLimit, TrainingVideo, ProspectingWhatsAppMessage, ...OPPORTUNITY_ENTITIES],
        synchronize: configService.get('DB_SYNCHRONIZE', configService.get('NODE_ENV') === 'development' ? 'true' : 'false') === 'true',
        migrations: [PilotTrustFeatures1758200000000, CustomerRequestStatuses1758300000000, AnalyticsEvents1758400000000, ShopAvailability1758500000000, CustomerRequestAttachments1758600000000, ListingSponsoring1758700000000, UserAvatar1758800000000, ServiceVideos1758900000000, InstitutionMedia1759000000000, InstitutionPdfs1759100000000, QuoteDetails1759200000000, ServiceExternalUrls1759300000000, ListingAiImages1759400000000, PromotionCodes1759500000000, PromotionRedemptions1759600000000, PromotionMaxUses1759700000000, AiImageGenerations1759800000000, PromotionPlanRestrictions1759900000000, ServiceSponsoring1760000000000, CustomerRequestPayments1760100000000, CustomerRequestAdminReplies1760200000000, CatalogDemoFlags1760300000000, PilotFunnelProvenance1760400000000, Invoices1760500000000, CustomerRequestBusinessBrief1760600000000, ServicePriceNullable1760700000000, ListingOffers1760800000000, ListingOfferNegotiation1760900000000, IwomipayTransactions1761000000000, PaymentCardMethod1761100000000, ArtisanFormalizationProfile1761200000000, OpportunityWatch1761300000000, ShopDistrict1761400000000, UserGeography1761500000000, SubscriptionPaymentStatus1761600000000, ArtisanPartnerCommissions1761700000000, ExternalGroupConnectors1761800000000, PartnershipRequests1761900000000, PartnerCommissionRate1762000000000, CustomerRequestDistrict1762100000000, NotchPayTransactions1762200000000, SubscriptionNotchPay1762300000000, OpportunityCollectionQuality1762400000000, OpportunityRecommendations1762500000000, OpportunityWhatsAppDelivery1762600000000, CompanyProspects1762700000000, CompanyAgreements1762800000000, OpportunityDisclosures1762900000000, CompanyAccounts1763000000000, DisclosureCompanyLink1763100000000, CompanyOpportunityFollowUps1763200000000, CompanyProspectRevisions1763300000000, CompanyProspectSourceDate1763400000000, CompanyFollowUpDeclarations1763500000000, CompanyConnectionDeclarations1763600000000, OpportunityContracts1763700000000, OpportunityContractCorrections1763800000000, OpportunityCommissions1763900000000, ArtisanInvitations1764000000000, ArtisanProspects1764100000000, AgentAutomation1764200000000, CompanyInterest1764300000000, TrainingVideos1764400000000, CcimaCompanyImport1764500000000, ArtisanSourceLeads1764600000000, ProspectingWhatsAppMessages1764700000000],
        // En production `synchronize` est désactivé : le schéma évolue uniquement par migrations.
        migrationsRun: configService.get('DB_SYNCHRONIZE', configService.get('NODE_ENV') === 'development' ? 'true' : 'false') !== 'true',
        logging: configService.get('NODE_ENV') === 'development',
        retryAttempts: Number(configService.get('DB_RETRY_ATTEMPTS', 10)),
        retryDelay: Number(configService.get('DB_RETRY_DELAY', 3000)),
      }),
    }),
    TypeOrmModule.forFeature([User, Listing, Order, Payment, Review, Message, InstitutionalResource, InstitutionalProgram, ArtisanFormalization, Shop, Notification, Service, ServiceOrder, ServiceQuote, ServicePayment, ServiceReview, ServiceValidationHistory, ProgramApplication, Subscription, SubscriptionPlan, PromotionCode, PromotionRedemption, AiImageGeneration, Payout, CustomerRequest, Report, AnalyticsEvent, Invoice, ListingOffer, ExternalGroupConnector, ExternalGroupProposal, PartnershipRequest, ArtisanInvitation, ArtisanProspect, AgentExecution]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
