import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { Order, Payment, Listing, User } from '../../entities/index.js';
import { ShopsService } from '../shops/shops.service.js';
import { OrangeMoneyService } from './orange-money.service.js';
import { NotchPayService, type NotchPayCustomerDetails, type NotchPayMethod, type NotchPayPaymentResult } from './notchpay.service.js';
import { calculateCollectedCommissionBreakdown, getPlatformCommissionRate } from './platform-commission.js';
import { InvoicesService } from '../invoices/invoices.service.js';

/**
 * Workflow escrow Mobile Money :
 * 1. webpayment  → l'argent du client est bloqué (status PENDING → escrow)
 * 2. confirmation vendeur ("produit disponible") sinon annulation + remboursement
 * 3. vérification transporteur (récupéré + conforme) sinon annulation + remboursement
 * 4. réception confirmée par le client
 * 5. disbursement → libération du paiement vers le vendeur
 * 6. refund      → remboursement automatique en cas de problème
 */
@Injectable()
export class EscrowService {
  constructor(
    @InjectRepository(Order)
    private ordersRepository: Repository<Order>,
    private dataSource: DataSource,
    private shopsService: ShopsService,
    private orangeMoneyService: OrangeMoneyService,
    private notchPayService: NotchPayService,
    private invoicesService: InvoicesService,
  ) { }

  /** Étape 1 — Initialisation d'un paiement Mobile Money ou carte via Notch Pay. */
  async initiateNotchPayPayment(
    orderId: string,
    buyerId: string,
    method: NotchPayMethod,
    payerPhone?: string,
    customerDetails?: NotchPayCustomerDetails,
  ) {
    const order = await this.ordersRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.buyerId !== buyerId) throw new ForbiddenException('Cette commande ne vous concerne pas');
    if (order.paymentMethod !== method) {
      throw new BadRequestException('Le moyen de paiement ne correspond pas à cette commande');
    }
    if (order.status === 'cancelled') throw new BadRequestException('Cette commande a été annulée');
    if (method !== 'card' && !payerPhone?.trim()) {
      throw new BadRequestException('Le numéro du payeur est obligatoire');
    }

    const payment = await this.dataSource.getRepository(Payment).findOne({ where: { orderId } });
    if (!payment) throw new NotFoundException('Paiement introuvable');
    if (payment.status !== 'pending') throw new BadRequestException('Ce paiement a déjà été traité');
    if (payment.notchpayReference && payment.notchpayTransactionId) {
      const previousResult = await this.notchPayService.getPaymentStatus(
        payment.notchpayTransactionId,
        payment.notchpayReference,
      );
      if (previousResult.status === 'PENDING') {
        return {
          reference: previousResult.reference,
          transactionId: previousResult.transactionId,
          authorizationUrl: payment.notchpayAuthorizationUrl,
          status: previousResult.status,
          message: previousResult.message,
        };
      }
      if (previousResult.status === 'SUCCESS') {
        return this.applyNotchPayStatus(orderId, payment.notchpayReference, previousResult);
      }
      payment.notchpayReference = null;
      payment.notchpayTransactionId = null;
      payment.notchpayAuthorizationUrl = null;
      await this.dataSource.getRepository(Payment).save(payment);
    }
    if (payment.notchpayReference && !payment.notchpayTransactionId) {
      payment.notchpayReference = null;
      payment.notchpayTransactionId = null;
      payment.notchpayAuthorizationUrl = null;
      await this.dataSource.getRepository(Payment).save(payment);
    }

    const reference = payment.notchpayReference || `${orderId}-${randomBytes(8).toString('hex')}`;
    if (!payment.notchpayReference) {
      payment.notchpayReference = reference;
      await this.dataSource.getRepository(Payment).save(payment);
    }
    const notchPayResult = await this.notchPayService.initializePayment({
      amount: Number(order.totalPrice),
      reference,
      method,
      customer: {
        name: customerDetails?.name,
        email: customerDetails?.email,
        phone: customerDetails?.phone || payerPhone,
        address: customerDetails?.address,
        city: customerDetails?.city,
      },
      description: `ArtisanConnect commande ${orderId.slice(0, 8)}`,
    });
    if (notchPayResult.reference !== reference) {
      throw new BadRequestException('La référence de transaction retournée par Notch Pay ne correspond pas');
    }
    if (notchPayResult.status === 'FAILED') {
      throw new BadRequestException(notchPayResult.message || 'Notch Pay a refusé le paiement');
    }

    await this.dataSource.transaction(async (manager) => {
      const currentPayment = await manager.findOne(Payment, { where: { orderId } });
      if (!currentPayment) throw new NotFoundException('Paiement introuvable');
      if (currentPayment.status !== 'pending') throw new BadRequestException('Ce paiement a déjà été traité');
      if (currentPayment.notchpayReference !== reference) {
        throw new BadRequestException('La transaction Notch Pay de cette commande a changé');
      }

      currentPayment.notchpayReference = notchPayResult.reference;
      currentPayment.notchpayTransactionId = notchPayResult.transactionId;
      currentPayment.notchpayAuthorizationUrl = notchPayResult.authorizationUrl || null;
      if (notchPayResult.status === 'SUCCESS') currentPayment.status = 'confirmed';
      await manager.save(currentPayment);
      if (notchPayResult.status === 'SUCCESS') {
        await manager.update(Order, orderId, { status: 'confirmed' });
      }
    });
    if (notchPayResult.status === 'SUCCESS') await this.invoicesService.issueForOrder(orderId);

    return {
      reference: notchPayResult.reference,
      transactionId: notchPayResult.transactionId,
      authorizationUrl: notchPayResult.authorizationUrl || null,
      status: notchPayResult.status,
      message: notchPayResult.message,
    };
  }

  async initiateWebpayment(orderId: string, buyerId: string, payerPhone?: string) {
    return this.initiateNotchPayPayment(orderId, buyerId, 'orange_money', payerPhone);
  }

  async checkNotchPayStatus(orderIdOrReference: string, requesterId: string) {
    const isOrderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderIdOrReference);
    const payment = await this.dataSource.getRepository(Payment).findOne({
      where: isOrderId
        ? [
            { orderId: orderIdOrReference },
            { notchpayReference: orderIdOrReference },
          ]
        : { notchpayReference: orderIdOrReference },
    });
    if (!payment) throw new NotFoundException('Paiement introuvable');
    const order = await this.ordersRepository.findOne({ where: { id: payment.orderId } });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.buyerId !== requesterId && order.sellerId !== requesterId) {
      throw new ForbiddenException('Cette commande ne vous concerne pas');
    }
    if (!payment.notchpayReference) {
      throw new BadRequestException('Aucune transaction Notch Pay n’est associée à ce paiement');
    }
    if (payment.status === 'refunded') throw new BadRequestException('Ce paiement a été remboursé');
    const result = await this.notchPayService.getPaymentStatus(
      payment.notchpayTransactionId!,
      payment.notchpayReference,
    );
    return this.applyNotchPayStatus(payment.orderId, payment.notchpayReference, result);
  }

  async handleNotchPayWebhook(body: Record<string, unknown>) {
    const eventType = String(body.type || '').trim();
    if (!['payment.complete', 'payment.failed', 'payment.canceled', 'payment.expired'].includes(eventType)) {
      throw new BadRequestException('Événement webhook Notch Pay non pris en charge');
    }
    const data = body.data && typeof body.data === 'object'
      ? body.data as Record<string, unknown>
      : {};
    const reference = String(data.reference || '').trim();
    if (!reference) {
      throw new BadRequestException('Référence Notch Pay absente');
    }
    const payment = await this.dataSource.getRepository(Payment).findOne({ where: { notchpayReference: reference } });
    if (!payment) throw new NotFoundException('Transaction Notch Pay introuvable');
    const result = await this.notchPayService.getPaymentStatus(
      payment.notchpayTransactionId!,
      reference,
    );
    return this.applyNotchPayStatus(payment.orderId, reference, result);
  }

  private async applyNotchPayStatus(orderId: string, reference: string, result: NotchPayPaymentResult) {
    const payment = await this.dataSource.transaction(async (manager) => {
      const currentPayment = await manager.findOne(Payment, { where: { orderId } });
      if (!currentPayment || currentPayment.notchpayReference !== reference) {
        throw new NotFoundException('Transaction Notch Pay introuvable');
      }
      if (currentPayment.status === 'refunded') throw new BadRequestException('Ce paiement a été remboursé');
      if (result.status === 'SUCCESS' && currentPayment.status === 'pending') {
        currentPayment.status = 'confirmed';
        await manager.save(currentPayment);
        await manager.update(Order, orderId, { status: 'confirmed' });
      }
      return currentPayment;
    });

    if (result.status === 'SUCCESS') await this.invoicesService.issueForOrder(orderId);
    return {
      success: true,
      orderId,
      reference: result.reference,
      transactionId: result.transactionId,
      authorizationUrl: payment.notchpayAuthorizationUrl,
      status: result.status,
      paymentStatus: payment.status,
      message: result.message,
    };
  }

  async handleOrangeCallback(body: Record<string, unknown>) {
    const orderId = String(body.order_id || body.orderId || '').trim();
    if (!orderId) throw new BadRequestException('order_id Orange Money absent');

    const result = await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, { where: { orderId } });
      if (!payment) throw new NotFoundException('Paiement Orange Money introuvable');
      if (payment.notchpayReference) {
        throw new BadRequestException('Cette transaction doit être confirmée par le webhook Notch Pay');
      }
      if (!payment.orangeMoneyNotifToken) {
        throw new BadRequestException('Aucun jeton de notification Orange Money n’est associé à ce paiement');
      }

      const callback = await this.orangeMoneyService.handleCallback(body, payment.orangeMoneyNotifToken);
      payment.orangeMoneyTransactionId = callback.transactionId || payment.orangeMoneyTransactionId;

      if (callback.status === 'SUCCESS') {
        payment.status = 'confirmed';
        await manager.save(payment);
        await manager.update(Order, orderId, { status: 'confirmed' });
        return { success: true, orderId, status: 'SUCCESS', transactionId: payment.orangeMoneyTransactionId };
      }

      payment.status = 'pending';
      await manager.save(payment);
      return { success: true, orderId, status: 'FAILED', transactionId: payment.orangeMoneyTransactionId };
    });

    if (result.status === 'SUCCESS') await this.invoicesService.issueForOrder(orderId);
    return result;
  }

  /** Étape 2 — Le vendeur confirme que le produit est disponible. */
  async confirmAvailability(orderId: string, sellerId: string): Promise<Order> {
    const order = await this.getEscrowOrder(orderId, sellerId, 'seller');
    if (order.status !== 'pending' && order.status !== 'confirmed') {
      throw new BadRequestException('Cette commande ne peut plus être confirmée');
    }
    await this.ordersRepository.update(orderId, { sellerConfirmedAvailability: true, status: 'confirmed' });
    return this.ordersRepository.findOneOrFail({ where: { id: orderId } });
  }

  /** Étape 2bis — Produit indisponible : annulation + remboursement automatique. */
  async rejectAvailability(orderId: string, sellerId: string) {
    const order = await this.getEscrowOrder(orderId, sellerId, 'seller');
    if (order.status === 'completed') {
      throw new BadRequestException('Cette commande est déjà terminée');
    }
    return this.cancelAndRefund(orderId, 'Produit indisponible — vendeur', sellerId);
  }

  /** Étape 3 — Le transporteur confirme récupération + conformité. */
  async carrierVerify(orderId: string, carrierId: string, data: { pickedUp: boolean; conform: boolean }) {
    const order = await this.getEscrowOrder(orderId, carrierId, 'carrier');
    if (!order.sellerConfirmedAvailability) {
      throw new BadRequestException('Le vendeur doit confirmer la disponibilité avant le retrait');
    }
    if (!data.pickedUp || !data.conform) {
      // Produit refusé par le transporteur : annulation, remboursement, vendeur bloqué.
      await this.ordersRepository.update(orderId, {
        carrierId,
        cancellationReason: 'Produit non conforme au retrait',
      });
      await this.cancelAndRefund(orderId, 'Produit non conforme — transporteur', carrierId);
      return { refunded: true as const };
    }
    await this.ordersRepository.update(orderId, {
      carrierId,
      carrierPickedUp: true,
      carrierVerified: true,
    });
    return { refunded: false as const };
  }

  /** Étape 4 — Le client confirme la réception du produit. */
  async confirmReception(orderId: string, buyerId: string): Promise<Order> {
    const order = await this.getEscrowOrder(orderId, buyerId, 'buyer');
    if (order.deliveryMethod === 'carrier' && !order.carrierVerified) {
      throw new BadRequestException('Le transporteur doit vérifier le produit avant la réception');
    }
    await this.ordersRepository.update(orderId, { buyerConfirmedReception: true });
    return this.ordersRepository.findOneOrFail({ where: { id: orderId } });
  }

  /** Étape 5 — Libération du paiement vers le vendeur (disbursement). */
  async disburse(orderId: string, requesterId: string) {
    const order = await this.ordersRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.buyerId !== requesterId && order.sellerId !== requesterId) {
      throw new ForbiddenException('Cette commande ne vous concerne pas');
    }
    if (!order.buyerConfirmedReception) {
      throw new BadRequestException('Le client doit confirmer la réception avant le versement');
    }

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, { where: { orderId } });
      if (!payment) throw new NotFoundException('Paiement introuvable');
      if (payment.status === 'refunded') throw new BadRequestException('Ce paiement a été remboursé');
      if (payment.status === 'captured') return payment;
      if (payment.status !== 'confirmed') throw new BadRequestException('Le paiement doit être confirmé avant le versement');

      // Intégration réelle : POST /v1/disbursement vers le numéro Mobile Money du vendeur.
      const commissionRate = order.commissionRate == null
        ? getPlatformCommissionRate()
        : Number(order.commissionRate);
      const partner = order.partnerId
        ? await manager.findOne(User, {
          where: { id: order.partnerId },
          select: { id: true, partnerCommissionRate: true },
        })
        : null;
      const { platformFee, partnerCommission } = calculateCollectedCommissionBreakdown(
        Number(order.totalPrice),
        payment.method,
        partner?.partnerCommissionRate,
        commissionRate,
      );
      payment.status = 'captured';
      await manager.save(payment);
      await manager.update(Order, orderId, { status: 'completed', platformFee, partnerCommission });
      await this.shopsService.recordSuccessfulSale(order.sellerId);
      return payment;
    });
  }

  /** Étape 6 — Remboursement (produit indisponible, non conforme, vendeur muet…). */
  async cancelAndRefund(orderId: string, reason: string, requesterId?: string) {
    const order = await this.ordersRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.status === 'completed') {
      throw new BadRequestException('Une commande terminée ne peut pas être remboursée');
    }
    if (requesterId && order.sellerId === requesterId) {
      // Le vendeur qui annule après avoir encaissé est considéré fautif (fraude).
      await this.shopsService.setActiveSellerShopsSuspended(order.sellerId);
    }

    return this.dataSource.transaction(async (manager) => {
      // Intégration réelle : POST /v1/refund Orange Money.
      await manager.update(Payment, { orderId }, { status: 'refunded' });
      await manager.increment(Listing, { id: order.listingId }, 'stock', order.quantity);
      await manager.update(Order, orderId, { status: 'cancelled', cancellationReason: reason });
      return { refunded: true as const, reason };
    });
  }

  private async getEscrowOrder(orderId: string, userId: string, role: 'seller' | 'buyer' | 'carrier') {
    const order = await this.ordersRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (!['orange_money', 'momo', 'card'].includes(order.paymentMethod)) {
      throw new BadRequestException('Ce workflow concerne uniquement les paiements Mobile Money');
    }
    if (role === 'seller' && order.sellerId !== userId) {
      throw new ForbiddenException('Seul le vendeur peut effectuer cette action');
    }
    if (role === 'buyer' && order.buyerId !== userId) {
      throw new ForbiddenException('Seul le client peut effectuer cette action');
    }
    // Transporteur : tout utilisateur authentifié distinct de l'acheteur et du vendeur (phase 1).
    if (role === 'carrier' && (order.buyerId === userId || order.sellerId === userId)) {
      throw new ForbiddenException('Un tiers doit vérifier le produit');
    }
    return order;
  }
}
