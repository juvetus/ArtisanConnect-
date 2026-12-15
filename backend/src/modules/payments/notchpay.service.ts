import { BadGatewayException, BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

export type NotchPayStatus = 'PENDING' | 'SUCCESS' | 'FAILED';
export type NotchPayMethod = 'momo' | 'orange_money' | 'card';

export interface NotchPayCustomerDetails {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
}

export interface NotchPayPaymentResult {
  reference: string;
  transactionId: string;
  status: NotchPayStatus;
  authorizationUrl?: string;
  message?: string;
}

export interface NotchPayWebhookHeaders {
  'x-notch-signature'?: string;
}

interface NotchPayApiResponse {
  code?: number;
  status?: string;
  message?: string;
  authorization_url?: string;
  transaction?: {
    id?: string;
    reference?: string;
    merchant_reference?: string;
    trxref?: string;
    status?: string;
  };
}

@Injectable()
export class NotchPayService {
  private readonly publicKey: string | undefined;
  private readonly webhookHash: string | undefined;
  private readonly baseUrl: string;
  private readonly frontendUrl: string;
  private readonly mode: 'mock' | 'test' | 'live';

  constructor(private readonly config: ConfigService) {
    this.publicKey = this.config.get<string>('NOTCHPAY_PUBLIC_KEY')?.trim();
    this.webhookHash = this.config.get<string>('NOTCHPAY_WEBHOOK_HASH')?.trim();
    this.baseUrl = (this.config.get<string>('NOTCHPAY_BASE_URL')
      || 'https://api.notchpay.co').replace(/\/+$/, '');
    this.frontendUrl = (this.config.get<string>('FRONTEND_URL')
      || 'http://localhost:3000').replace(/\/+$/, '');
    this.mode = (this.config.get<string>('NOTCHPAY_MODE') || 'mock') as 'mock' | 'test' | 'live';
    if (!['mock', 'test', 'live'].includes(this.mode)) {
      throw new BadRequestException('NOTCHPAY_MODE doit être mock, test ou live');
    }
    if (this.mode !== 'mock' && !this.publicKey) {
      throw new BadRequestException('NOTCHPAY_PUBLIC_KEY est requis pour Notch Pay');
    }
    if (this.mode !== 'mock' && !this.webhookHash) {
      throw new BadRequestException('NOTCHPAY_WEBHOOK_HASH est requis pour vérifier les webhooks Notch Pay');
    }
  }

  async initializePayment(input: {
    amount: number;
    reference: string;
    method: NotchPayMethod;
    customer: NotchPayCustomerDetails;
    description: string;
  }): Promise<NotchPayPaymentResult> {
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new BadRequestException('Le montant Notch Pay doit être un entier positif');
    }
    if (!input.reference.trim()) {
      throw new BadRequestException('La référence Notch Pay est requise');
    }

    if (this.mode === 'mock') {
      return {
        reference: input.reference,
        transactionId: `NOTCHPAY-MOCK-${input.reference}`,
        status: 'PENDING',
        message: 'Paiement Notch Pay simulé : aucun appel externe effectué.',
      };
    }

    const customer = {
      ...(input.customer.name ? { name: input.customer.name } : {}),
      ...(input.customer.email ? { email: input.customer.email } : {}),
      ...(input.customer.phone ? { phone: input.customer.phone } : {}),
    };
    const response = await this.post<NotchPayApiResponse>('/payments', {
      amount: input.amount,
      currency: 'XAF',
      customer,
      description: input.description,
      reference: input.reference,
      callback: `${this.frontendUrl}/orders?notchpay=1`,
      locked_currency: 'XAF',
      locked_country: 'CM',
      ...(input.method === 'momo' ? { locked_channel: 'cm.mtn' } : {}),
      ...(input.method === 'orange_money' ? { locked_channel: 'cm.orange' } : {}),
      ...(input.customer.address || input.customer.city
        ? {
            address: {
              ...(input.customer.address ? { address_line1: input.customer.address } : {}),
              ...(input.customer.city ? { city: input.customer.city } : {}),
              country: 'CM',
            },
          }
        : {}),
    });

    const transaction = response.transaction;
    const transactionId = String(transaction?.id || transaction?.reference || '').trim();
    const reference = String(transaction?.merchant_reference || transaction?.trxref || input.reference).trim();
    if (!transactionId) {
      throw new BadGatewayException('Notch Pay n’a pas retourné l’identifiant de transaction');
    }
    if (reference !== input.reference) {
      throw new BadGatewayException('La référence Notch Pay retournée ne correspond pas');
    }
    if (!response.authorization_url) {
      throw new BadGatewayException('Notch Pay n’a pas retourné la page de paiement');
    }

    return {
      reference,
      transactionId,
      status: this.parseStatus(transaction?.status),
      authorizationUrl: response.authorization_url,
      message: response.message,
    };
  }

  async getPaymentStatus(transactionId: string, expectedReference: string): Promise<NotchPayPaymentResult> {
    if (!transactionId.trim() || !expectedReference.trim()) {
      throw new BadRequestException('Les références Notch Pay sont requises');
    }
    if (this.mode === 'mock') {
      return {
        reference: expectedReference,
        transactionId: `NOTCHPAY-MOCK-${expectedReference}`,
        status: 'PENDING',
      };
    }

    const response = await this.get<NotchPayApiResponse>(
      `/payments/${encodeURIComponent(transactionId)}`,
    );
    const transaction = response.transaction;
    const returnedTransactionId = String(transaction?.id || transaction?.reference || '').trim();
    const returnedReference = String(transaction?.merchant_reference || transaction?.trxref || expectedReference).trim();
    if (!returnedTransactionId) {
      throw new BadGatewayException('Notch Pay n’a pas retourné l’identifiant de transaction');
    }
    if (returnedReference !== expectedReference) {
      throw new BadGatewayException('La référence Notch Pay retournée ne correspond pas');
    }

    return {
      reference: returnedReference,
      transactionId: returnedTransactionId,
      status: this.parseStatus(transaction?.status),
      message: response.message,
    };
  }

  verifyWebhookSignature(headers: NotchPayWebhookHeaders, rawBody?: Buffer): void {
    if (this.mode === 'mock') return;
    if (!rawBody?.length) {
      throw new UnauthorizedException('Body brut indisponible pour vérifier le webhook Notch Pay');
    }
    const signature = headers['x-notch-signature']?.trim();
    if (!signature) {
      throw new UnauthorizedException('Signature Notch Pay absente');
    }
    const expected = createHmac('sha256', this.webhookHash!).update(rawBody).digest('hex');
    const signatureBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) {
      throw new UnauthorizedException('Signature Notch Pay invalide');
    }
  }

  private parseStatus(status?: string): NotchPayStatus {
    const normalized = status?.toLowerCase();
    if (normalized === 'complete') return 'SUCCESS';
    if (normalized === 'pending' || normalized === 'processing') return 'PENDING';
    if (normalized === 'failed' || normalized === 'canceled' || normalized === 'expired') return 'FAILED';
    throw new BadGatewayException(`Statut Notch Pay non reconnu : ${String(status)}`);
  }

  private async post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: this.publicKey!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return this.parseResponse<T>(response);
  }

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      headers: { Authorization: this.publicKey! },
    });
    return this.parseResponse<T>(response);
  }

  private async parseResponse<T>(response: Response): Promise<T> {
    let data: T & { message?: string };
    try {
      data = await response.json() as T & { message?: string };
    } catch {
      throw new BadGatewayException(`Réponse JSON invalide reçue de Notch Pay (HTTP ${response.status})`);
    }
    if (!response.ok) {
      throw new BadGatewayException(data.message || `Notch Pay a répondu avec HTTP ${response.status}`);
    }
    return data;
  }
}
