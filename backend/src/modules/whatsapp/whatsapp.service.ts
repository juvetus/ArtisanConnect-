import { BadRequestException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface WhatsAppWebhookHeaders {
  'x-hub-signature-256'?: string;
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(private readonly config: ConfigService) {}

  async sendNotification(phone: string | null | undefined, recipientName: string, title: string, content: string, link: string, isAdmin = false): Promise<boolean> {
    return (await this.sendNotificationDetailed(phone, recipientName, title, content, link, isAdmin)).success;
  }

  async sendNotificationDetailed(phone: string | null | undefined, recipientName: string, title: string, content: string, link: string, isAdmin = false): Promise<WhatsAppSendResult> {
    const recipient = phone?.trim() || (isAdmin ? this.config.get<string>('ADMIN_WHATSAPP_PHONE', '+33782510546') : undefined);
    if (!recipient) {
      return { success: false, errorCode: 'PHONE_MISSING', errorMessage: 'Numéro WhatsApp absent' };
    }
    return this.sendTemplateDetailed(recipient, [recipientName, `${title}: ${content}`, link]);
  }

  async sendCompanyInterestNotification(phone: string, recipientName: string, title: string, content: string, link: string): Promise<WhatsAppSendResult> {
    const template = this.config.get<string>('COMPANY_INTEREST_WHATSAPP_TEMPLATE')?.trim();
    if (!template) return { success: false, errorCode: 'CONFIG_MISSING', errorMessage: 'Modèle WhatsApp entreprise absent' };
    return this.sendTemplateDetailed(phone, [recipientName, `${title}: ${content}`, link], template);
  }

  assertProspectingReplyConfigured() {
    if (!this.config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim() || !this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim()) {
      throw new ServiceUnavailableException('Configuration WhatsApp incomplète');
    }
    const version = this.config.get<string>('WHATSAPP_GRAPH_API_VERSION', 'v22.0');
    if (!/^v\d+\.\d+$/.test(version)) throw new ServiceUnavailableException('Version de l’API WhatsApp invalide');
  }

  async sendProspectingReply(recipientId: string, text: string): Promise<string> {
    this.assertProspectingReplyConfigured();
    if (!/^[1-9]\d{8,14}$/.test(recipientId) || !text.trim() || text.length > 4096) throw new BadRequestException('Destinataire ou message WhatsApp invalide');
    const version = this.config.get<string>('WHATSAPP_GRAPH_API_VERSION', 'v22.0');
    let response: Response;
    try {
      response = await fetch(`https://graph.facebook.com/${version}/${this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.config.get<string>('WHATSAPP_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: recipientId, type: 'text', text: { body: text } }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ServiceUnavailableException('Résultat WhatsApp incertain. Vérifiez le fournisseur avant toute nouvelle tentative.');
    }
    if (!response.ok) throw new ServiceUnavailableException(`WhatsApp a refusé la demande (HTTP ${response.status}). Vérifiez le fournisseur avant toute nouvelle tentative.`);
    let payload: { messages?: { id?: unknown }[] };
    try { payload = await response.json() as typeof payload; }
    catch { throw new ServiceUnavailableException('Réponse WhatsApp illisible. Vérifiez le fournisseur avant toute nouvelle tentative.'); }
    const providerId = payload.messages?.[0]?.id;
    if (typeof providerId !== 'string' || !providerId || providerId.length > 255) {
      throw new ServiceUnavailableException('Identifiant WhatsApp absent. Vérifiez le fournisseur avant toute nouvelle tentative.');
    }
    return providerId;
  }

  private async sendTemplateDetailed(phone: string | null | undefined, parameters: string[], selectedTemplate?: string): Promise<WhatsAppSendResult> {
    const accessToken = this.config.get<string>('WHATSAPP_ACCESS_TOKEN');
    const phoneNumberId = this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID');
    const templateName = selectedTemplate || this.config.get<string>('WHATSAPP_NOTIFICATION_TEMPLATE')
      || this.config.get<string>('WHATSAPP_SERVICE_REQUEST_TEMPLATE');
    if (!accessToken || !phoneNumberId || !templateName || !phone) {
      return {
        success: false,
        errorCode: 'CONFIG_MISSING',
        errorMessage: 'Configuration WhatsApp incomplète',
      };
    }

    const recipient = this.normalizePhone(phone);
    if (!recipient) {
      return {
        success: false,
        errorCode: 'INVALID_PHONE',
        errorMessage: 'Numéro WhatsApp invalide',
      };
    }

    const version = this.config.get<string>('WHATSAPP_GRAPH_API_VERSION', 'v22.0');
    try {
      const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: templateName,
            language: { code: this.config.get<string>('WHATSAPP_TEMPLATE_LANGUAGE', 'fr') },
            components: [{
              type: 'body',
              parameters: parameters.map((text) => ({ type: 'text', text: text.slice(0, 1024) })),
            }],
          },
        }),
      });
      let data: {
        messages?: { id?: string }[];
        error?: { code?: number; message?: string };
      } = {};
      try {
        data = await response.json() as typeof data;
      } catch {
        if (response.ok) {
          return { success: true };
        }
      }
      if (!response.ok) {
        const errorCode = data.error?.code ? String(data.error.code) : `HTTP_${response.status}`;
        const errorMessage = data.error?.message || `WhatsApp a répondu avec HTTP ${response.status}`;
        this.logger.warn(`WhatsApp template delivery failed: ${errorCode} ${errorMessage}`);
        return { success: false, errorCode, errorMessage };
      }
      return {
        success: true,
        messageId: data.messages?.[0]?.id,
      };
    } catch (error) {
      this.logger.warn(`WhatsApp template delivery failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return {
        success: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: error instanceof Error ? error.message : 'Erreur réseau WhatsApp',
      };
    }
  }

  verifyWebhookSignature(headers: WhatsAppWebhookHeaders, rawBody?: Buffer): void {
    const appSecret = this.config.get<string>('WHATSAPP_APP_SECRET')?.trim();
    if (!appSecret) {
      throw new UnauthorizedException('WHATSAPP_APP_SECRET requis pour vérifier les webhooks');
    }
    if (!rawBody?.length) {
      throw new UnauthorizedException('Body brut indisponible pour vérifier le webhook WhatsApp');
    }
    const signature = headers['x-hub-signature-256']?.trim();
    if (!signature?.startsWith('sha256=')) {
      throw new UnauthorizedException('Signature WhatsApp absente');
    }
    const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
    const received = Buffer.from(signature.slice(7), 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (received.length !== expectedBuffer.length || !timingSafeEqual(received, expectedBuffer)) {
      throw new UnauthorizedException('Signature WhatsApp invalide');
    }
  }

  private normalizePhone(phone: string): string | null {
    const trimmed = phone.trim();
    const hasInternationalPrefix = trimmed.startsWith('+') || trimmed.startsWith('00');
    const digits = trimmed.startsWith('+')
      ? trimmed.slice(1).replace(/\D/g, '')
      : trimmed.startsWith('00')
        ? trimmed.slice(2).replace(/\D/g, '')
        : trimmed.replace(/\D/g, '');
    const international = hasInternationalPrefix || digits.startsWith('237')
      ? digits
      : digits.startsWith('0')
        ? `237${digits.slice(1)}`
        : `237${digits}`;
    return international.length >= 9 ? international : null;
  }
}