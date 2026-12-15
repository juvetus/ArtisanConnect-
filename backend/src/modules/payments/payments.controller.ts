import { BadRequestException, Controller, Get, Post, Param, Body, ForbiddenException, NotFoundException, Headers, RawBody } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { EscrowService } from './escrow.service.js';
import { OrangeMoneyService } from './orange-money.service.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { MomoService, type MomoWebhookHeaders } from '../momo/momo.service.js';
import { NotchPayService, type NotchPayCustomerDetails, type NotchPayMethod, type NotchPayWebhookHeaders } from './notchpay.service.js';

@Controller('payments')
export class PaymentsController {
  constructor(
    private paymentsService: PaymentsService,
    private escrowService: EscrowService,
    private orangeMoneyService: OrangeMoneyService,
    private momoService: MomoService,
    private notchPayService: NotchPayService,
  ) {}

  @Get('order/:orderId')
  async getPaymentByOrder(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    const payment = await this.paymentsService.findByOrder(orderId);
    if (!payment) throw new NotFoundException('Paiement introuvable');
    if (payment.order.buyerId !== user.id && payment.order.sellerId !== user.id) {
      throw new ForbiddenException('Ce paiement ne vous concerne pas');
    }
    return payment;
  }

  @Post('order/:orderId/confirm-cash')
  async confirmCashPayment(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.paymentsService.confirmCashPayment(orderId, user.id);
  }

  @Post('order/:orderId/orange-money/confirm-test')
  async confirmOrangeMoneyTest(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.paymentsService.confirmOrangeMoneyTest(orderId, user.id);
  }

  @Post('order/:orderId/momo/initiate')
  async initiateMomoPayment(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() body: { payerPhone?: string },
  ) {
    return this.paymentsService.initiateMomoPayment(orderId, user.id, body.payerPhone);
  }

  @Post('order/:orderId/momo/confirm')
  async confirmMomoPayment(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.paymentsService.confirmMomoPayment(orderId, user.id);
  }

  @Public()
  @Post('momo/webhook')
  async momoWebhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: MomoWebhookHeaders,
    @RawBody() rawBody?: Buffer,
  ) {
    this.momoService.verifyWebhookSignature(headers, rawBody);
    return this.paymentsService.handleMomoWebhook(body);
  }

  // --- Workflow escrow Orange Money ---

  /** Étape 1 — Paiement bloqué (webpayment). */
  @Post('order/:orderId/webpayment')
  async webpayment(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() body: { payerPhone?: string },
  ) {
    return this.escrowService.initiateWebpayment(orderId, user.id, body.payerPhone);
  }

  @Post('order/:orderId/notchpay')
  async initiateNotchPayPayment(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() body: { method?: NotchPayMethod; payerPhone?: string; customerDetails?: NotchPayCustomerDetails },
  ) {
    if (!body.method || !['momo', 'orange_money', 'card'].includes(body.method)) {
      throw new BadRequestException('Moyen de paiement Notch Pay invalide');
    }
    return this.escrowService.initiateNotchPayPayment(
      orderId,
      user.id,
      body.method,
      body.payerPhone,
      body.customerDetails,
    );
  }

  /** Étape 2 — Vendeur : produit disponible (ou annulation + remboursement). */
  @Post('order/:orderId/confirm-availability')
  async confirmAvailability(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.confirmAvailability(orderId, user.id);
  }

  @Post('order/:orderId/reject-availability')
  async rejectAvailability(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.rejectAvailability(orderId, user.id);
  }

  /** Étape 3 — Transporteur : récupération + conformité. */
  @Post('order/:orderId/carrier-verify')
  async carrierVerify(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() body: { pickedUp: boolean; conform: boolean },
  ) {
    return this.escrowService.carrierVerify(orderId, user.id, body);
  }

  /** Étape 4 — Client : réception confirmée. */
  @Post('order/:orderId/confirm-reception')
  async confirmReception(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.confirmReception(orderId, user.id);
  }

  /** Étape 5 — Libération du paiement (disbursement). */
  @Post('order/:orderId/disbursement')
  async disbursement(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.disburse(orderId, user.id);
  }

  /** Étape 6 — Remboursement. */
  @Post('order/:orderId/refund')
  async refund(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.cancelAndRefund(orderId, 'Remboursement demandé', user.id);
  }

  // --- Endpoints dédiés Orange Money ---

  /** Callback IPN public pour les notifications émises par Orange Money. */
  @Public()
  @Post('orange/callback')
  async orangeCallback(@Body() body: Record<string, unknown>) {
    return this.escrowService.handleOrangeCallback(body);
  }

  /** Webhook Notch Pay : la signature est vérifiée puis le statut est recontrôlé auprès de l’API. */
  @Public()
  @Post('notchpay/webhook')
  async notchPayWebhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: NotchPayWebhookHeaders,
    @RawBody() rawBody?: Buffer,
  ) {
    this.notchPayService.verifyWebhookSignature(headers, rawBody);
    return this.escrowService.handleNotchPayWebhook(body);
  }

  @Get('notchpay/status/:orderId')
  async getNotchPayStatus(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.escrowService.checkNotchPayStatus(orderId, user.id);
  }

  /** Vérification du statut direct d'une transaction Orange Money. */
  @Get('orange/status/:orderId')
  async getOrangeStatus(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
  ) {
    const payment = await this.paymentsService.findByOrder(orderId);
    if (!payment) throw new NotFoundException('Paiement introuvable');
    if (payment.order.buyerId !== user.id && payment.order.sellerId !== user.id) {
      throw new ForbiddenException('Accès refusé');
    }
    if (payment.notchpayReference) {
      return this.escrowService.checkNotchPayStatus(orderId, user.id);
    }
    return this.orangeMoneyService.checkTransactionStatus(
      orderId,
      Number(payment.amount),
      payment.orangeMoneyTransactionId || payment.id,
    );
  }
}
