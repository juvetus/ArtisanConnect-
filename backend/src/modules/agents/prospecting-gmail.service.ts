import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const LABEL = 'ArtisanConnect/Prospection';
const PAGE_SIZE = 20;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

@Injectable()
export class ProspectingGmailService {
  constructor(private readonly config: ConfigService) {}

  private async json(url: string, init: RequestInit): Promise<Record<string, unknown>> {
    let response: Response;
    try { response = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) }); }
    catch { throw new ServiceUnavailableException('Connexion Gmail impossible. Réessayez après vérification de la configuration.'); }
    if (!response.ok) throw new ServiceUnavailableException(`Gmail a refusé la demande (HTTP ${response.status}). Vérifiez les autorisations.`);
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new ServiceUnavailableException('Réponse Gmail illisible.'); }
    const result = record(data);
    if (!result) throw new ServiceUnavailableException('Réponse Gmail invalide.');
    return result;
  }

  async list() {
    if (this.config.get<string>('PROSPECTING_GMAIL_ENABLED', 'false') !== 'true') {
      throw new ServiceUnavailableException('Lecture Gmail désactivée. Configurez et activez le libellé de prospection.');
    }
    const clientId = this.config.get<string>('PROSPECTING_GMAIL_CLIENT_ID')?.trim();
    const clientSecret = this.config.get<string>('PROSPECTING_GMAIL_CLIENT_SECRET')?.trim();
    const refreshToken = this.config.get<string>('PROSPECTING_GMAIL_REFRESH_TOKEN')?.trim();
    const mailbox = this.config.get<string>('PROSPECTING_GMAIL_MAILBOX')?.trim().toLowerCase();
    if (!clientId || !clientSecret || !refreshToken || !mailbox) throw new ServiceUnavailableException('Configuration Gmail incomplète.');
    const token = await this.json('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
    });
    if (typeof token.access_token !== 'string' || !token.access_token) throw new ServiceUnavailableException('Jeton Gmail absent.');
    const scopes = typeof token.scope === 'string' ? token.scope.split(/\s+/) : [];
    if (!scopes.includes('https://www.googleapis.com/auth/gmail.readonly') ||
      scopes.some((scope) => scope === 'https://mail.google.com/' || (scope.startsWith('https://www.googleapis.com/auth/gmail.') && scope !== 'https://www.googleapis.com/auth/gmail.readonly'))) {
      throw new ServiceUnavailableException('Le jeton Gmail doit disposer uniquement de la portée Gmail en lecture seule.');
    }
    const headers = { Authorization: `Bearer ${token.access_token}` };
    const base = 'https://gmail.googleapis.com/gmail/v1/users/me';
    const profile = await this.json(`${base}/profile`, { headers });
    if (typeof profile.emailAddress !== 'string' || profile.emailAddress.trim().toLowerCase() !== mailbox) {
      throw new ServiceUnavailableException('La boîte Gmail autorisée ne correspond pas à la configuration.');
    }
    const labelData = await this.json(`${base}/labels`, { headers });
    if (!Array.isArray(labelData.labels)) throw new ServiceUnavailableException('Liste des libellés Gmail invalide.');
    const labels = labelData.labels.map(record).filter((label) => label?.name === LABEL);
    if (labels.length !== 1 || typeof labels[0]?.id !== 'string' || !labels[0].id) {
      throw new ServiceUnavailableException(`Le libellé Gmail ${LABEL} est introuvable ou ambigu.`);
    }
    const labelId = labels[0].id;
    const params = new URLSearchParams({ labelIds: labelId, q: '-in:sent -in:drafts -in:spam -in:trash', maxResults: String(PAGE_SIZE) });
    const page = await this.json(`${base}/messages?${params}`, { headers });
    if (page.messages !== undefined && !Array.isArray(page.messages)) throw new ServiceUnavailableException('Liste de messages Gmail invalide.');
    const ids = (page.messages ?? []) as unknown[];
    if (ids.length > PAGE_SIZE) throw new ServiceUnavailableException('Liste de messages Gmail inattendue.');
    const items = await Promise.all(ids.map(async (value) => {
      const id = record(value)?.id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new ServiceUnavailableException('Identifiant Gmail invalide.');
      const query = new URLSearchParams({ format: 'metadata' });
      for (const header of ['From', 'Subject', 'Date']) query.append('metadataHeaders', header);
      const message = await this.json(`${base}/messages/${encodeURIComponent(id)}?${query}`, { headers });
      if (!Array.isArray(message.labelIds) || !message.labelIds.includes(labelId)) {
        throw new ServiceUnavailableException('Un message ne porte plus le libellé autorisé ; actualisez la liste.');
      }
      if (message.labelIds.some((label) => ['SENT', 'DRAFT', 'SPAM', 'TRASH'].includes(String(label)))) return null;
      const payload = record(message.payload);
      if (!payload || !Array.isArray(payload.headers)) throw new ServiceUnavailableException('En-têtes Gmail indisponibles.');
      const header = (name: string) => {
        const found = payload.headers as unknown[];
        const match = found.map(record).find((item) => typeof item?.name === 'string' && item.name.toLowerCase() === name);
        return typeof match?.value === 'string' ? match.value.slice(0, 300) : '';
      };
      return { id, from: header('from'), subject: header('subject'), date: header('date'), snippet: typeof message.snippet === 'string' ? message.snippet.slice(0, 300) : '' };
    }));
    return { items: items.filter((item) => item !== null), truncated: typeof page.nextPageToken === 'string' && page.nextPageToken.length > 0 };
  }
}
