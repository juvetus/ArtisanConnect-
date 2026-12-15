import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FoundExternalGroup } from './meta-group-adapter.js';

type LinkedInOrganization = {
  id?: number | string;
  vanityName?: string;
  localizedName?: string;
  localizedDescription?: string;
  locations?: unknown[];
};

type LinkedInOrganizationResponse = {
  elements?: LinkedInOrganization[];
  error?: { message?: string };
};

@Injectable()
export class LinkedInOrganizationAdapter {
  constructor(private readonly config: ConfigService) {}

  async search(input: { keywords: string[]; region?: string }): Promise<FoundExternalGroup[]> {
    const { token, vanityName, version } = this.credentials();
    const url = new URL('https://api.linkedin.com/rest/organizations');
    url.searchParams.set('q', 'vanityName');
    url.searchParams.set('vanityName', vanityName);
    const response = await fetch(url, {
      headers: this.headers(token, version),
    });
    const data = await response.json() as LinkedInOrganizationResponse;
    if (!response.ok) throw new BadRequestException(data.error?.message || 'La recherche LinkedIn a échoué.');

    const organization = data.elements?.[0];
    if (!organization?.id) throw new BadRequestException('La page LinkedIn configurée est introuvable.');

    const name = organization.localizedName?.trim() || organization.vanityName?.trim() || vanityName;
    const normalizedKeywords = input.keywords.map((keyword) => keyword.trim().toLowerCase()).filter(Boolean);
    const normalizedRegion = input.region?.trim().toLowerCase();
    const haystack = `${name} ${organization.vanityName ?? ''} ${JSON.stringify(organization.locations ?? [])}`.toLowerCase();
    const matchedKeywords = normalizedKeywords.filter((keyword) => haystack.includes(keyword));
    if (normalizedKeywords.length && !matchedKeywords.length) return [];
    if (normalizedRegion && !haystack.includes(normalizedRegion)) return [];

    return [{
      platform: 'linkedin',
      externalId: String(organization.id),
      name,
      url: `https://www.linkedin.com/company/${organization.vanityName ?? vanityName}`,
      description: organization.localizedDescription?.trim() || null,
      region: input.region?.trim() || null,
      relevanceScore: Math.min(100, 70 + matchedKeywords.length * 10 + (normalizedRegion ? 10 : 0)),
      reason: matchedKeywords.length
        ? `Page LinkedIn autorisée correspondant à: ${matchedKeywords.join(', ')}`
        : 'Page LinkedIn autorisée configurée pour ArtisanConnect',
    }];
  }

  async sendPost(organizationId: string, message: string): Promise<void> {
    const { token, version } = this.credentials();
    const response = await fetch('https://api.linkedin.com/rest/posts', {
      method: 'POST',
      headers: {
        ...this.headers(token, version),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        author: `urn:li:organization:${organizationId}`,
        commentary: message.slice(0, 3000),
        visibility: 'PUBLIC',
        distribution: {
          feedDistribution: 'MAIN_FEED',
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: 'PUBLISHED',
        isReshareDisabledByAuthor: false,
      }),
    });
    const contentType = response.headers?.get?.('content-type') ?? '';
    const data = contentType.includes('application/json')
      ? await response.json() as { message?: string; error?: { message?: string } }
      : {};
    if (!response.ok) {
      throw new BadRequestException(data.error?.message || data.message || 'La publication LinkedIn a échoué.');
    }
  }

  private credentials() {
    const token = this.config.get<string>('LINKEDIN_ACCESS_TOKEN')?.trim();
    const vanityName = this.config.get<string>('LINKEDIN_ORGANIZATION_VANITY')?.trim();
    if (!token || !vanityName) {
      throw new BadRequestException('Configurez LINKEDIN_ACCESS_TOKEN et LINKEDIN_ORGANIZATION_VANITY avant d’activer LinkedIn.');
    }
    return {
      token,
      vanityName,
      version: this.config.get<string>('LINKEDIN_API_VERSION')?.trim() || '202611',
    };
  }

  private headers(token: string, version: string) {
    return {
      Authorization: `Bearer ${token}`,
      'Linkedin-Version': version,
      'X-Restli-Protocol-Version': '2.0.0',
    };
  }
}
