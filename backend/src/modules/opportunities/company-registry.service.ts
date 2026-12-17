import { BadGatewayException, BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompanyProspect } from '../../entities/company-prospect.entity.js';

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

@Injectable()
export class CompanyRegistryService {
  constructor(
    @InjectRepository(CompanyProspect) private readonly prospects: Repository<CompanyProspect>,
    private readonly config: ConfigService,
  ) {}

  private async request(path: string, method: 'GET' | 'POST', body?: object): Promise<unknown> {
    const key = this.config.get<string>('TOPOGRAPH_API_KEY')?.trim();
    if (this.config.get('TOPOGRAPH_ENABLED', 'false') !== 'true' || !key) {
      throw new ServiceUnavailableException('Topograph non activé ou non configuré');
    }
    let response: Response;
    try {
      response = await fetch(`https://api.topograph.co${path}`, {
        method, headers: { 'x-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new BadGatewayException('Topograph est inaccessible ou a expiré');
    }
    if (!response.ok) throw new BadGatewayException(`Topograph a répondu HTTP ${response.status}`);
    try { return await response.json() as unknown; }
    catch { throw new BadGatewayException('Réponse Topograph invalide'); }
  }

  async search(prospectId: string) {
    const prospect = await this.prospects.findOneBy({ id: prospectId });
    if (!prospect) throw new NotFoundException('Prospect introuvable');
    const query = prospect.name.trim();
    if (query.length < 2 || query.length > 200) throw new BadRequestException('Nom de recherche invalide');
    const params = new URLSearchParams({ country: 'CM', query });
    const result = await this.request(`/v2/search?${params}`, 'GET');
    if (!Array.isArray(result)) throw new BadGatewayException('Réponse Topograph invalide');
    return result.slice(0, 20).map((value: unknown) => {
      const item = object(value);
      if (!item || typeof item.id !== 'string' || typeof item.legalName !== 'string' || item.countryCode !== 'CM') {
        throw new BadGatewayException('Résultat Topograph invalide ou hors Cameroun');
      }
      return { id: item.id, legalName: item.legalName };
    });
  }

  async profile(id: unknown, approved: unknown) {
    if (approved !== true) throw new BadRequestException('Validation administrative requise pour la recherche potentiellement payante');
    if (typeof id !== 'string' || !id.trim() || id.length > 200) throw new BadRequestException('Identifiant de registre invalide');
    return this.parseProfile(await this.request('/v2/company', 'POST', {
      countryCode: 'CM', id: id.trim(), dataPoints: ['company'], mode: 'verification',
    }));
  }

  async profileResult(requestId: unknown) {
    if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new BadRequestException('Identifiant de demande invalide');
    return this.parseProfile(await this.request(`/v2/company/${encodeURIComponent(requestId)}`, 'GET'));
  }

  private parseProfile(value: unknown) {
    const result = object(value);
    const request = object(result?.request);
    const dataStatus = object(request?.dataStatus);
    const dataPoints = object(dataStatus?.dataPoints);
    const companyStatus = object(dataPoints?.company);
    const company = object(result?.company);
    if (typeof request?.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(request.requestId) || typeof companyStatus?.status !== 'string') {
      throw new BadGatewayException('Statut de la demande Topograph invalide');
    }
    if (companyStatus.status === 'succeeded' && (!company || company.countryCode !== 'CM' || typeof company.id !== 'string' || typeof company.legalName !== 'string')) {
      throw new BadGatewayException('Profil Topograph incomplet ou hors Cameroun');
    }
    const status = object(company?.status);
    return {
      requestId: request.requestId,
      state: companyStatus.status,
      company: companyStatus.status === 'succeeded' && company ? {
        id: company.id,
        legalName: company.legalName,
        active: typeof status?.active === 'boolean' ? status.active : null,
        status: typeof status?.localName === 'string' ? status.localName : null,
      } : null,
    };
  }
}
