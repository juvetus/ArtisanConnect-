import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FoundExternalGroup } from './meta-group-adapter.js';

type WhatsAppActiveGroup = {
  id?: string;
  subject?: string;
  created_at?: string;
};

type WhatsAppInviteLinkResponse = {
  invite_link?: string;
  error?: { message?: string };
};

type WhatsAppFoundGroup = FoundExternalGroup & { platform: 'whatsapp' };

@Injectable()
export class WhatsAppGroupAdapter {
  constructor(private readonly config: ConfigService) {}

  async search(input: { keywords: string[]; region?: string }): Promise<FoundExternalGroup[]> {
    const { token, phoneNumberId, version } = this.credentials();
    const url = new URL(`https://graph.facebook.com/${version}/${phoneNumberId}/groups`);
    url.searchParams.set('limit', '25');
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const data = await response.json() as {
      data?: { groups?: WhatsAppActiveGroup[] };
      error?: { message?: string };
    };
    if (!response.ok) throw new BadRequestException(data.error?.message || 'La recherche WhatsApp Groups a échoué.');

    const normalizedKeywords = input.keywords.map((keyword) => keyword.trim().toLowerCase()).filter(Boolean);
    const normalizedRegion = input.region?.trim().toLowerCase();
    const groups: Array<Promise<WhatsAppFoundGroup | null>> = (data.data?.groups ?? [])
      .filter((group): group is WhatsAppActiveGroup & { id: string; subject: string } => Boolean(group.id && group.subject))
      .map(async (group) => {
        const haystack = group.subject.toLowerCase();
        const matchedKeywords = normalizedKeywords.filter((keyword) => haystack.includes(keyword));
        if (normalizedKeywords.length && !matchedKeywords.length) return null;
        if (normalizedRegion && !haystack.includes(normalizedRegion)) return null;
        const inviteLink = await this.inviteLink(group.id, token, version);
        return {
          platform: 'whatsapp' as const,
          externalId: group.id,
          name: group.subject,
          url: inviteLink,
          description: null,
          region: input.region?.trim() || null,
          relevanceScore: Math.min(100, 50 + matchedKeywords.length * 20),
          reason: matchedKeywords.length
            ? `Correspondance WhatsApp: ${matchedKeywords.join(', ')}`
            : 'Groupe actif créé ou géré par le numéro WhatsApp Business autorisé',
        };
      });
    return (await Promise.all(groups)).filter((group): group is WhatsAppFoundGroup => group !== null);
  }

  async sendMessage(groupId: string, message: string): Promise<void> {
    const { token, phoneNumberId, version } = this.credentials();
    const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'group',
        to: groupId,
        type: 'text',
        text: { preview_url: true, body: message.slice(0, 4096) },
      }),
    });
    const data = await response.json() as { error?: { message?: string } };
    if (!response.ok) throw new BadRequestException(data.error?.message || 'L’envoi du message au groupe WhatsApp a échoué.');
  }

  private async inviteLink(groupId: string, token: string, version: string): Promise<string> {
    const response = await fetch(`https://graph.facebook.com/${version}/${groupId}/invite_link`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json() as WhatsAppInviteLinkResponse;
    if (!response.ok || !data.invite_link) {
      throw new BadRequestException(data.error?.message || 'Le lien d’invitation du groupe WhatsApp est indisponible.');
    }
    return data.invite_link;
  }

  private credentials() {
    const token = this.config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim();
    const phoneNumberId = this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    if (!token || !phoneNumberId) {
      throw new BadRequestException('Configurez WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID avant d’activer WhatsApp Groups.');
    }
    return {
      token,
      phoneNumberId,
      version: this.config.get<string>('WHATSAPP_GRAPH_API_VERSION')?.trim() || 'v27.0',
    };
  }
}
