import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExternalGroupConnector, type ExternalGroupPlatform } from '../../entities/external-group-connector.entity.js';
import { ExternalGroupProposal } from '../../entities/external-group-proposal.entity.js';
import { MetaGroupAdapter } from './meta-group-adapter.js';
import { WhatsAppGroupAdapter } from './whatsapp-group-adapter.js';
import { LinkedInOrganizationAdapter } from './linkedin-organization-adapter.js';
import { GoogleGroupAdapter } from './google-group-adapter.js';

const PLATFORMS: ExternalGroupPlatform[] = ['meta', 'whatsapp', 'linkedin', 'google'];

export type GroupConnectorConfigInput = {
  enabled: boolean;
  keywords: string[];
  region?: string;
};

@Injectable()
export class GroupConnectorsService {
  constructor(
    private readonly config: ConfigService,
    private readonly metaAdapter: MetaGroupAdapter,
    private readonly whatsappAdapter: WhatsAppGroupAdapter,
    private readonly linkedinAdapter: LinkedInOrganizationAdapter,
    private readonly googleAdapter: GoogleGroupAdapter,
    @InjectRepository(ExternalGroupConnector) private readonly connectors: Repository<ExternalGroupConnector>,
    @InjectRepository(ExternalGroupProposal) private readonly proposals: Repository<ExternalGroupProposal>,
  ) {}

  async list() {
    await this.ensureConnectors();
    const [connectors, proposals] = await Promise.all([
      this.connectors.find({ order: { platform: 'ASC' } }),
      this.proposals.find({ order: { createdAt: 'DESC' }, take: 200 }),
    ]);
    return {
      connectors: connectors.map((connector) => ({
        ...connector,
        adapterAvailable: connector.platform === 'meta' || connector.platform === 'whatsapp' || connector.platform === 'linkedin' || connector.platform === 'google',
      })),
      proposals,
    };
  }

  async configure(platform: ExternalGroupPlatform, input: GroupConnectorConfigInput) {
    if (!PLATFORMS.includes(platform)) throw new BadRequestException('Plateforme de connecteur inconnue');
    if (!['meta', 'whatsapp', 'linkedin', 'google'].includes(platform)) throw new BadRequestException('Ce connecteur est prévu mais pas encore disponible.');
    const connector = await this.getConnector(platform);
    const keywords = [...new Set((input.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean))].slice(0, 20);
    if (input.enabled && platform === 'meta' && !this.config.get<string>('META_ACCESS_TOKEN')?.trim()) {
      throw new BadRequestException('Configurez META_ACCESS_TOKEN avant d’activer le connecteur Meta.');
    }
    if (input.enabled && platform === 'whatsapp'
      && (!this.config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim() || !this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim())) {
      throw new BadRequestException('Configurez WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID avant d’activer WhatsApp Groups.');
    }
    if (input.enabled && platform === 'linkedin'
      && (!this.config.get<string>('LINKEDIN_ACCESS_TOKEN')?.trim()
        || !this.config.get<string>('LINKEDIN_ORGANIZATION_VANITY')?.trim())) {
      throw new BadRequestException('Configurez LINKEDIN_ACCESS_TOKEN et LINKEDIN_ORGANIZATION_VANITY avant d’activer LinkedIn.');
    }
    if (input.enabled && platform === 'google'
      && (!this.config.get<string>('GOOGLE_WORKSPACE_DOMAIN')?.trim()
        || (!this.config.get<string>('GOOGLE_ACCESS_TOKEN')?.trim()
          && (!this.config.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON')?.trim()
            || !this.config.get<string>('GOOGLE_WORKSPACE_DELEGATED_ADMIN')?.trim())))) {
      throw new BadRequestException('Configurez GOOGLE_WORKSPACE_DOMAIN et GOOGLE_ACCESS_TOKEN ou le couple GOOGLE_SERVICE_ACCOUNT_JSON / GOOGLE_WORKSPACE_DELEGATED_ADMIN.');
    }
    connector.enabled = input.enabled;
    connector.keywords = keywords;
    connector.region = input.region?.trim() || null;
    return this.connectors.save(connector);
  }

  async search(platform: ExternalGroupPlatform) {
    const connector = await this.getConnector(platform);
    if (!connector.enabled) throw new BadRequestException('Activez le connecteur avant de lancer la recherche.');
    if (!['meta', 'whatsapp', 'linkedin', 'google'].includes(platform)) throw new BadRequestException('Ce connecteur est prévu mais pas encore disponible.');
    const groups = platform === 'meta'
      ? await this.metaAdapter.search({ keywords: connector.keywords, region: connector.region ?? undefined })
      : platform === 'whatsapp'
        ? await this.whatsappAdapter.search({ keywords: connector.keywords, region: connector.region ?? undefined })
        : platform === 'linkedin'
          ? await this.linkedinAdapter.search({ keywords: connector.keywords, region: connector.region ?? undefined })
          : await this.googleAdapter.search({ keywords: connector.keywords, region: connector.region ?? undefined });
    const saved = await Promise.all(groups.map(async (group) => {
      const existing = await this.proposals.findOne({ where: { connectorId: connector.id, externalId: group.externalId } });
      const proposal = existing ?? this.proposals.create({ connectorId: connector.id, platform: platform, externalId: group.externalId });
      Object.assign(proposal, group, { connectorId: connector.id, platform });
      return this.proposals.save(proposal);
    }));
    connector.lastSearchAt = new Date();
    await this.connectors.save(connector);
    return { count: saved.length, proposals: saved };
  }

  async reviewProposal(id: string, adminId: string, decision: 'approve' | 'reject', notes?: string) {
    const proposal = await this.getProposal(id);
    if (proposal.status !== 'proposed') throw new BadRequestException('Cette proposition a déjà été examinée.');
    proposal.status = decision === 'approve' ? 'approved' : 'rejected';
    proposal.reviewedBy = adminId;
    proposal.reviewedAt = new Date();
    proposal.reviewNotes = notes?.trim() || null;
    return this.proposals.save(proposal);
  }

  async prepareRequest(id: string, adminId: string, message: string) {
    const proposal = await this.getProposal(id);
    if (proposal.status !== 'approved') throw new BadRequestException('La proposition doit être approuvée avant la préparation.');
    const requestMessage = message?.trim();
    if (!requestMessage) throw new BadRequestException('Le message de demande est requis.');
    proposal.status = 'request_prepared';
    proposal.requestMessage = requestMessage.slice(0, 4000);
    proposal.reviewedBy = adminId;
    proposal.requestPreparedAt = new Date();
    return this.proposals.save(proposal);
  }

  async markRequestSent(id: string, adminId: string) {
    const proposal = await this.getProposal(id);
    if (proposal.platform === 'whatsapp' || proposal.platform === 'linkedin') {
      throw new BadRequestException('Utilisez l’envoi officiel de la plateforme au lieu de marquer la demande comme envoyée.');
    }
    if (proposal.status !== 'request_prepared') throw new BadRequestException('Préparez la demande avant de la marquer comme envoyée.');
    proposal.status = 'request_sent';
    proposal.reviewedBy = adminId;
    proposal.requestSentAt = new Date();
    return this.proposals.save(proposal);
  }

  async sendRequest(id: string, adminId: string) {
    const proposal = await this.getProposal(id);
    if (!['whatsapp', 'linkedin'].includes(proposal.platform)) {
      throw new BadRequestException('Cet endpoint est réservé à WhatsApp Groups ou LinkedIn.');
    }
    if (proposal.status !== 'request_prepared' || !proposal.requestMessage) {
      throw new BadRequestException('Préparez la demande avant de l’envoyer à la plateforme.');
    }
    if (proposal.platform === 'whatsapp') {
      await this.whatsappAdapter.sendMessage(proposal.externalId, proposal.requestMessage);
    } else {
      await this.linkedinAdapter.sendPost(proposal.externalId, proposal.requestMessage);
    }
    proposal.status = 'request_sent';
    proposal.reviewedBy = adminId;
    proposal.requestSentAt = new Date();
    return this.proposals.save(proposal);
  }

  private async ensureConnectors() {
    const existing = await this.connectors.find();
    const existingPlatforms = new Set(existing.map((connector) => connector.platform));
    const missing = PLATFORMS.filter((platform) => !existingPlatforms.has(platform))
      .map((platform) => this.connectors.create({ platform, enabled: false, keywords: [], region: null }));
    if (missing.length) await this.connectors.save(missing);
  }

  private async getConnector(platform: ExternalGroupPlatform) {
    await this.ensureConnectors();
    const connector = await this.connectors.findOne({ where: { platform } });
    if (!connector) throw new NotFoundException('Connecteur introuvable');
    return connector;
  }

  private async getProposal(id: string) {
    const proposal = await this.proposals.findOne({ where: { id } });
    if (!proposal) throw new NotFoundException('Proposition introuvable');
    return proposal;
  }
}
