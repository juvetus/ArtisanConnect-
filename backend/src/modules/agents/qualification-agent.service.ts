import { BadRequestException, Injectable } from '@nestjs/common';
import { CustomerRequestsService } from '../customer-requests/customer-requests.service.js';
import type { ContactPreference, CustomerRequestType } from '../../entities/customer-request.entity.js';

export type QualificationAgentInput = {
  category?: string;
  city?: string;
  description?: string;
  budgetMin?: number;
  budgetMax?: number;
  requestedDate?: string;
  contactPreference?: ContactPreference;
  contactPhone?: string;
  requestType?: CustomerRequestType;
  organizationName?: string;
  requestedQuantity?: number;
};

const CATEGORY_KEYWORDS: Array<{ category: string; keywords: string[] }> = [
  { category: 'electricite', keywords: ['electrique', 'electricite', 'cablage', 'disjoncteur', 'prise'] },
  { category: 'maconnerie', keywords: ['macon', 'maconnerie', 'beton', 'mur', 'dalle'] },
  { category: 'plomberie', keywords: ['plombier', 'plomberie', 'fuite', 'canalisation', 'toilette'] },
  { category: 'menuiserie', keywords: ['menuiserie', 'menuisier', 'bois', 'porte', 'fenetre'] },
  { category: 'peinture', keywords: ['peinture', 'peintre', 'repeindre', 'mur'] },
  { category: 'carrelage', keywords: ['carrelage', 'carreleur', 'carreau'] },
  { category: 'soudure', keywords: ['soudure', 'soudeur', 'acier', 'metal'] },
  { category: 'serrurerie', keywords: ['serrurier', 'serrurerie', 'serrure', 'porte'] },
  { category: 'climatisation', keywords: ['climatisation', 'climaticien', 'climatiseur'] },
];

function normalize(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function inferCategory(description: string): string | null {
  const normalized = normalize(description);
  return CATEGORY_KEYWORDS.find(({ keywords }) => keywords.some((keyword) => normalized.includes(keyword)))?.category ?? null;
}

@Injectable()
export class QualificationAgentService {
  constructor(private readonly customerRequests: CustomerRequestsService) {}

  async qualify(clientId: string, input: QualificationAgentInput) {
    const category = input.category?.trim() || inferCategory(input.description ?? '');
    const city = input.city?.trim();
    const description = input.description?.trim();
    const missingFields: string[] = [];
    if (!category) missingFields.push('category');
    if (!city) missingFields.push('city');
    if (!description || description.length < 20) missingFields.push('description');
    if (missingFields.length) {
      return {
        status: 'needs_information' as const,
        missingFields,
        message: 'Complétez les informations manquantes pour qualifier la demande.',
      };
    }
    if (!category || !city || !description) {
      throw new BadRequestException('Les informations de qualification sont incomplètes');
    }
    if (input.budgetMin !== undefined && input.budgetMax !== undefined && input.budgetMin > input.budgetMax) {
      throw new BadRequestException('Le budget minimum ne peut pas dépasser le budget maximum');
    }
    if (input.requestedDate && Number.isNaN(Date.parse(input.requestedDate))) {
      throw new BadRequestException('La date souhaitée est invalide');
    }

    const request = await this.customerRequests.create(clientId, {
      category,
      city,
      description,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      requestedDate: input.requestedDate,
      contactPreference: input.contactPreference,
      contactPhone: input.contactPhone,
      requestType: input.requestType,
      organizationName: input.organizationName,
      requestedQuantity: input.requestedQuantity,
    });
    return {
      status: 'ready' as const,
      request,
      qualification: { category, city, description },
    };
  }
}
