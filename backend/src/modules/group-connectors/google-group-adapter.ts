import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createSign } from 'node:crypto';
import type { FoundExternalGroup } from './meta-group-adapter.js';

type GoogleGroup = {
  id?: string;
  email?: string;
  name?: string;
  description?: string;
  directMembersCount?: string;
};

type GoogleGroupsResponse = {
  groups?: GoogleGroup[];
  error?: { message?: string };
};

type ServiceAccount = {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
};

@Injectable()
export class GoogleGroupAdapter {
  constructor(private readonly config: ConfigService) {}

  async search(input: { keywords: string[]; region?: string }): Promise<FoundExternalGroup[]> {
    const { accessToken, domain } = await this.credentials();
    const normalizedKeywords = input.keywords.map((keyword) => keyword.trim()).filter(Boolean);
    const normalizedRegion = input.region?.trim().toLowerCase();
    const queries = normalizedKeywords.length
      ? normalizedKeywords.map((keyword) => `name:'${keyword.replaceAll("'", "\\'")}'`)
      : [null];
    const found = await Promise.all(queries.map(async (query) => {
      const url = new URL('https://admin.googleapis.com/admin/directory/v1/groups');
      url.searchParams.set('domain', domain);
      url.searchParams.set('maxResults', '200');
      if (query) url.searchParams.set('query', query);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await response.json() as GoogleGroupsResponse;
      if (!response.ok) throw new BadRequestException(data.error?.message || 'La recherche Google Groups a échoué.');
      return data.groups ?? [];
    }));

    const unique = new Map<string, GoogleGroup>();
    for (const group of found.flat()) {
      if (group.id && group.email) unique.set(group.id, group);
    }
    return [...unique.values()]
      .map((group) => {
        const name = group.name?.trim() || group.email!;
        const haystack = `${name} ${group.description ?? ''} ${group.email ?? ''}`.toLowerCase();
        const matchedKeywords = normalizedKeywords.filter((keyword) => haystack.includes(keyword.toLowerCase()));
        const regionMatch = !normalizedRegion || haystack.includes(normalizedRegion);
        return {
          platform: 'google' as const,
          externalId: group.id!,
          name,
          url: `https://groups.google.com/g/${encodeURIComponent(group.email!)}`,
          description: group.description?.trim() || null,
          region: input.region?.trim() || null,
          relevanceScore: Math.min(100, 60 + matchedKeywords.length * 10 + (normalizedRegion && regionMatch ? 10 : 0)),
          reason: matchedKeywords.length
            ? `Correspondance Google Groups: ${matchedKeywords.join(', ')}`
            : 'Groupe Google Workspace du domaine autorisé',
          regionMatch,
        };
      })
      .filter((group) => (!normalizedKeywords.length || group.reason !== 'Groupe Google Workspace du domaine autorisé') && group.regionMatch)
      .map(({ regionMatch: _regionMatch, ...group }) => group);
  }

  async credentials(): Promise<{ accessToken: string; domain: string }> {
    const accessToken = this.config.get<string>('GOOGLE_ACCESS_TOKEN')?.trim();
    const domain = this.config.get<string>('GOOGLE_WORKSPACE_DOMAIN')?.trim();
    if (!domain) throw new BadRequestException('Configurez GOOGLE_WORKSPACE_DOMAIN avant d’activer Google Groups.');
    if (accessToken) return { accessToken, domain };

    const raw = this.config.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON')?.trim();
    const delegatedAdmin = this.config.get<string>('GOOGLE_WORKSPACE_DELEGATED_ADMIN')?.trim();
    if (!raw || !delegatedAdmin) {
      throw new BadRequestException('Configurez GOOGLE_ACCESS_TOKEN ou GOOGLE_SERVICE_ACCOUNT_JSON avec GOOGLE_WORKSPACE_DELEGATED_ADMIN.');
    }
    let account: ServiceAccount;
    try {
      account = JSON.parse(raw) as ServiceAccount;
    } catch {
      throw new BadRequestException('GOOGLE_SERVICE_ACCOUNT_JSON doit contenir un JSON valide.');
    }
    if (!account.client_email || !account.private_key) {
      throw new BadRequestException('GOOGLE_SERVICE_ACCOUNT_JSON doit contenir client_email et private_key.');
    }
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      iss: account.client_email,
      sub: delegatedAdmin,
      scope: 'https://www.googleapis.com/auth/admin.directory.group.readonly',
      aud: account.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })).toString('base64url');
    const assertion = `${header}.${payload}`;
    const signer = createSign('RSA-SHA256');
    signer.update(assertion);
    signer.end();
    const signature = signer.sign(account.private_key).toString('base64url');
    const response = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${assertion}.${signature}`,
      }),
    });
    const data = await response.json() as { access_token?: string; error_description?: string };
    if (!response.ok || !data.access_token) {
      throw new BadRequestException(data.error_description || 'Impossible d’obtenir un jeton Google Workspace.');
    }
    return { accessToken: data.access_token, domain };
  }
}
