import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ExternalGroupPlatform } from '../../entities/external-group-connector.entity.js';

export type FoundExternalGroup = {
  platform: ExternalGroupPlatform;
  externalId: string;
  name: string;
  url: string;
  description: string | null;
  region: string | null;
  relevanceScore: number;
  reason: string;
};

type MetaGroup = {
  id?: string;
  name?: string;
  description?: string;
  link?: string;
  privacy?: string;
};

@Injectable()
export class MetaGroupAdapter {
  constructor(private readonly config: ConfigService) {}

  async search(input: { keywords: string[]; region?: string }): Promise<FoundExternalGroup[]> {
    const token = this.config.get<string>('META_ACCESS_TOKEN')?.trim();
    if (!token) throw new BadRequestException('META_ACCESS_TOKEN doit être configuré pour activer le connecteur Meta.');

    const version = this.config.get<string>('META_GRAPH_API_VERSION')?.trim() || 'v27.0';
    const url = new URL(`https://graph.facebook.com/${version}/me/groups`);
    url.searchParams.set('fields', 'id,name,description,link,privacy');
    url.searchParams.set('limit', '100');

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json() as { data?: MetaGroup[]; error?: { message?: string } };
    if (!response.ok) {
      throw new BadRequestException(data.error?.message || 'La recherche Meta a échoué.');
    }

    const normalizedKeywords = input.keywords.map((keyword) => keyword.trim().toLowerCase()).filter(Boolean);
    const normalizedRegion = input.region?.trim().toLowerCase();
    return (data.data ?? [])
      .filter((group): group is MetaGroup & { id: string; name: string } => Boolean(group.id && group.name))
      .map((group) => {
        const haystack = `${group.name} ${group.description ?? ''}`.toLowerCase();
        const matchedKeywords = normalizedKeywords.filter((keyword) => haystack.includes(keyword));
        const regionMatch = normalizedRegion ? haystack.includes(normalizedRegion) : true;
        return {
          platform: 'meta' as const,
          externalId: group.id,
          name: group.name,
          url: group.link || `https://www.facebook.com/groups/${group.id}`,
          description: group.description?.trim() || null,
          region: input.region?.trim() || null,
          relevanceScore: Math.min(100, 40 + matchedKeywords.length * 15 + (regionMatch && normalizedRegion ? 10 : 0)),
          reason: matchedKeywords.length
            ? `Correspondance: ${matchedKeywords.join(', ')}`
            : 'Groupe Meta accessible avec le compte autorisé',
        };
      })
      .filter((group) => {
        const hasKeywordMatch = !normalizedKeywords.length || group.reason !== 'Groupe Meta accessible avec le compte autorisé';
        const hasRegionMatch = !normalizedRegion || `${group.name} ${group.description ?? ''}`.toLowerCase().includes(normalizedRegion);
        return hasKeywordMatch && hasRegionMatch;
      })
      .sort((first, second) => second.relevanceScore - first.relevanceScore);
  }
}
