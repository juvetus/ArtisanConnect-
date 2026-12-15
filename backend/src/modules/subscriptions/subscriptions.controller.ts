import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, Param, Patch, Post, RawBody, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { AdminPanelGuard } from '../auth/admin-panel.guard.js';
import { MomoService, type MomoWebhookHeaders } from '../momo/momo.service.js';
import { NotchPayService, type NotchPayWebhookHeaders } from '../payments/notchpay.service.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly momoService: MomoService,
    private readonly notchPayService: NotchPayService,
  ) {}

  /** Les tarifs sont publics : la page d'offres doit s'afficher sans compte. */
  @Public()
  @Get('plans')
  async getPlans() {
    return this.subscriptionsService.getPlans();
  }

  @Public()
  @Get('capabilities')
  getCapabilities() {
    return this.subscriptionsService.getCapabilities();
  }

  @Post('activate-promotion/:planId')
  activateWithPromotion(
    @CurrentUser() user: AuthUser,
    @Param('planId') planId: string,
    @Body() body: { promotionCode?: unknown },
  ) {
    return this.subscriptionsService.activateWithPromotion(user.id, planId, body?.promotionCode);
  }

  @Post('plan/default')
  async createDefaultPlan() {
    return this.subscriptionsService.createDefaultPlan();
  }

  @Post('create/:planId')
  async createSubscription(
    @CurrentUser() user: AuthUser,
    @Param('planId') planId: string,
    @Body() body: { payerPhone?: string; promotionCode?: string; paymentMethod?: 'momo' | 'orange_money' | 'card' },
  ) {
    if (body.paymentMethod && !['momo', 'orange_money', 'card'].includes(body.paymentMethod)) {
      throw new BadRequestException('Moyen de paiement abonnement invalide');
    }
    return this.subscriptionsService.createSubscription(
      user.id,
      planId,
      body.payerPhone,
      body.promotionCode,
      'notchpay',
      body.paymentMethod ?? 'momo',
    );
  }

  @Post('confirm/:referenceId')
  async confirmSubscription(@CurrentUser() user: AuthUser, @Param('referenceId') referenceId: string) {
    return this.subscriptionsService.confirmMomoPayment(user.id, referenceId);
  }

  @Get('user')
  async getMySubscriptions(@CurrentUser() user: AuthUser) {
    return this.subscriptionsService.findByUser(user.id);
  }

  @Get('status')
  async getPlanStatus(@CurrentUser() user: AuthUser) {
    return this.subscriptionsService.planStatus(user.id);
  }

  @UseGuards(AdminPanelGuard)
  @Get('admin/promotion-codes')
  listPromotionCodes(@CurrentUser() user: AuthUser) {
    if (user.role !== 'admin') throw new ForbiddenException('Action réservée aux administrateurs');
    return this.subscriptionsService.listPromotionCodes();
  }

  @UseGuards(AdminPanelGuard)
  @Post('admin/promotion-codes')
  createPromotionCode(@CurrentUser() user: AuthUser, @Body() body: { code: string; discountPercent: number; expiresAt?: string | null; maxUses?: number | null; allowedPlanSlugs?: string[] | null }) {
    if (user.role !== 'admin') throw new ForbiddenException('Action réservée aux administrateurs');
    return this.subscriptionsService.createPromotionCode(body);
  }

  @UseGuards(AdminPanelGuard)
  @Patch('admin/promotion-codes/:id/status')
  setPromotionCodeActive(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body('active') active: boolean) {
    if (user.role !== 'admin') throw new ForbiddenException('Action réservée aux administrateurs');
    return this.subscriptionsService.setPromotionCodeActive(id, Boolean(active));
  }

  @Public()
  @Post('webhook')
  async webhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: MomoWebhookHeaders,
    @RawBody() rawBody?: Buffer,
  ) {
    this.momoService.verifyWebhookSignature(headers, rawBody);
    return this.subscriptionsService.handleMomoWebhook(body);
  }

  @Public()
  @Post('notchpay/webhook')
  async notchPayWebhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: NotchPayWebhookHeaders,
    @RawBody() rawBody?: Buffer,
  ) {
    this.notchPayService.verifyWebhookSignature(headers, rawBody);
    return this.subscriptionsService.handleNotchPayWebhook(body);
  }
}
