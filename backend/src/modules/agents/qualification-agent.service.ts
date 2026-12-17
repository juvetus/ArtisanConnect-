import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CustomerRequestsService } from '../customer-requests/customer-requests.service.js';
import { AgentExecutionsService } from '../agent-executions/agent-executions.service.js';
import type { ContactPreference, CustomerRequestType } from '../../entities/customer-request.entity.js';

export type QualificationAgentInput = {
  category?: string;
  city?: string;
  district?: string;
  neighborhood?: string;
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

export const CATEGORY_KEYWORDS: Array<{ category: string; keywords: string[] }> = [
  { category: 'vannerie', keywords: ['vannerie', 'natte', 'natier', 'panier', 'fibre vegetale', 'rotin', 'bambou'] },
  { category: 'sculpture', keywords: ['sculpture', 'sculpteur', 'sculpter', 'bois grave', 'statue', 'masque'] },
  { category: 'poterie', keywords: ['poterie', 'potier', 'terre cuite', 'argile', 'ceramique'] },
  { category: 'tissage', keywords: ['tissage', 'tisser', 'tisseur', 'pagne', 'toghu', 'ndop', 'metier a tisser'] },
  { category: 'perlerie', keywords: ['perlerie', 'perles', 'bijoux de perles', 'collier perles'] },
  { category: 'bronze', keywords: ['bronze', 'dinanderie', 'fonte', 'metal art', 'objets en cuivre'] },
  { category: 'maroquinerie', keywords: ['maroquinerie', 'cuir', 'sac en cuir', 'portefeuille', 'ceinture'] },
  { category: 'mode', keywords: ['mode', 'pret a porter', 'vetement', 'habit', 'couture vestimentaire'] },
  { category: 'cosmetiques', keywords: ['savon naturel', 'huile naturelle', 'cosmetique naturel', 'beurre de karite'] },
  { category: 'agroalimentaire', keywords: ['miel', 'epices', 'cacao', 'agroalimentaire', 'produit local'] },
  { category: 'instruments', keywords: ['balafon', 'tam tam', 'instrument de musique'] },
  { category: 'peinture', keywords: ['peinture', 'peintre', 'arts plastiques', 'toile', 'tableau'] },
  { category: 'ameublement', keywords: ['ameublement', 'meuble', 'mobilier', 'decoration interieur'] },
  { category: 'vannerie_artisanale', keywords: ['panier artisanal', 'objets en fibres', 'fibres naturelles', 'vannerie artisanale'] },
  { category: 'bois_sculpte', keywords: ['bois sculpte', 'objet en bois', 'sculpture bois', 'gravure bois'] },
  { category: 'textile_traditionnel', keywords: ['textile traditionnel', 'broderie', 'tissu traditionnel', 'broder'] },
  { category: 'bijoux_artisanaux', keywords: ['bijoux artisanaux', 'bijou fait main', 'joaillerie artisanale'] },
  { category: 'cuir_artisanal', keywords: ['cuir artisanal', 'sac en cuir', 'chaussure en cuir', 'maroquinier'] },
  { category: 'poterie_artisanale', keywords: ['poterie artisanale', 'terre cuite artisanale', 'pot en argile'] },
  { category: 'art_mural', keywords: ['art mural', 'peinture murale', 'decoration murale', 'fresque'] },
  { category: 'instruments_traditionnels', keywords: ['instrument traditionnel', 'balafon', 'tam tam', 'harpe', 'xylophone'] },
  { category: 'alimentation_locale', keywords: ['aliment local', 'produit agricole local', 'manioc', 'plantain', 'igname'] },
  { category: 'plats_prepares', keywords: ['plat prepare', 'street food', 'repas prepare', 'cuisine a emporter'] },
  { category: 'fruits_legumes', keywords: ['fruit', 'legume', 'tomate', 'banane', 'ananas', 'marche agricole'] },
  { category: 'epices_condiments', keywords: ['epice', 'condiment', 'piment', 'ndole', 'assaisonnement'] },
  { category: 'boissons_locales', keywords: ['boisson locale', 'jus local', 'jus naturel', 'vin de palme', 'bissap'] },
  { category: 'vetements_seconde_main', keywords: ['friperie', 'vetement occasion', 'seconde main', 'depot vente'] },
  { category: 'chaussures_accessoires', keywords: ['chaussure', 'accessoire mode', 'sac', 'ceinture', 'sandale'] },
  { category: 'cosmetiques_beaute', keywords: ['cosmetique', 'beaute', 'creme', 'huile de beaute', 'produit de soin'] },
  { category: 'telephones_accessoires', keywords: ['telephone', 'smartphone', 'coque', 'chargeur', 'accessoire telephone'] },
  { category: 'electronique_occasion', keywords: ['electronique occasion', 'appareil occasion', 'ordinateur occasion', 'tele occasion'] },
  { category: 'articles_maison', keywords: ['article menager', 'ustensile', 'vaisselle', 'produit maison'] },
  { category: 'materiaux_construction', keywords: ['materiau de construction', 'ciment', 'brique', 'fer a beton', 'parpaing'] },
  { category: 'fournitures_scolaires', keywords: ['fourniture scolaire', 'cartable', 'cahier', 'stylo', 'bureau'] },
  { category: 'jouets', keywords: ['jouet', 'article enfant', 'jeu enfant', 'poupon'] },
  { category: 'accessoires_auto_moto', keywords: ['accessoire auto', 'accessoire moto', 'piece accessoire', 'pare choc'] },
  { category: 'produits_importes', keywords: ['produit importe', 'article divers', 'commerce general'] },
  { category: 'autres_produits', keywords: ['autre produit', 'produit divers', 'article non classe'] },
  { category: 'couture', keywords: ['couture', 'couturier', 'couturiere', 'tailleur', 'retoucher', 'robe', 'habit sur mesure'] },
  { category: 'coiffure', keywords: ['coiffure', 'coiffeur', 'coiffeuse', 'tresse', 'natte', 'perruque', 'salon'] },
  { category: 'menuiserie', keywords: ['menuiserie', 'menuisier', 'bois', 'porte', 'fenetre', 'cuisine en bois'] },
  { category: 'maconnerie', keywords: ['macon', 'maconnerie', 'beton', 'mur', 'dalle', 'fondation', 'carrelage', 'carreau'] },
  { category: 'plomberie', keywords: ['plombier', 'plomberie', 'fuite', 'canalisation', 'toilette', 'sanitaire', 'chauffe eau'] },
  { category: 'electricite', keywords: ['electrique', 'electricite', 'cablage', 'disjoncteur', 'prise', 'tableau electrique'] },
  { category: 'mecanique', keywords: ['mecanique', 'mecano', 'moto', 'voiture', 'garage', 'reparation moteur'] },
  { category: 'froid', keywords: ['climatisation', 'climaticien', 'climatiseur', 'froid', 'frigidaire', 'refrigeration'] },
  { category: 'reparation', keywords: ['reparation electronique', 'telephone en panne', 'ordinateur en panne', 'depannage electronique'] },
  { category: 'traiteur', keywords: ['traiteur', 'patisserie', 'gateau', 'mariage', 'service traiteur', 'repas evenement'] },
  { category: 'photographie', keywords: ['photographie', 'photographe', 'photo', 'video', 'cadreur', 'shooting'] },
  { category: 'soudure', keywords: ['soudure', 'soudeur', 'acier', 'metal', 'feronnerie', 'grille metallique'] },
  { category: 'developpement', keywords: ['developpement web', 'developpeur', 'application mobile', 'site web', 'logiciel'] },
  { category: 'infrastructure', keywords: ['reseau informatique', 'infrastructure it', 'serveur', 'cable reseau', 'wifi'] },
  { category: 'support_it', keywords: ['support informatique', 'depannage pc', 'ordinateur', 'maintenance informatique'] },
  { category: 'cybersecurite', keywords: ['cybersecurite', 'securite informatique', 'piratage', 'audit informatique'] },
  { category: 'agriculture', keywords: ['agriculture', 'maraichage', 'cultiver', 'champ', 'plantation', 'terre agricole'] },
  { category: 'elevage', keywords: ['elevage', 'poule', 'poulet', 'porc', 'bovin', 'caprin', 'ferme'] },
  { category: 'pisciculture', keywords: ['pisciculture', 'poisson', 'etang', 'ferme piscicole', 'alevin'] },
  { category: 'transformation_agro', keywords: ['transformation agroalimentaire', 'transformation alimentaire', 'mouture', 'sechage'] },
  { category: 'travaux_agricoles', keywords: ['travail agricole', 'tracteur', 'motoculteur', 'labour', 'debroussaillage'] },
  { category: 'nettoyage', keywords: ['nettoyage', 'entretien', 'menage', 'laver', 'desinfection'] },
  { category: 'blanchisserie', keywords: ['blanchisserie', 'pressing', 'linge', 'lavage'] },
  { category: 'jardinage', keywords: ['jardinage', 'jardinier', 'espace vert', 'tondre', 'elagage'] },
  { category: 'securite', keywords: ['gardiennage', 'securite', 'agent de securite', 'vigile', 'surveillance'] },
  { category: 'nuisibles', keywords: ['nuisible', 'desinfection', 'deratisation', 'insecte', 'punaises', 'cafards'] },
  { category: 'architecture', keywords: ['architecture', 'architecte', 'plan de maison', 'plan architectural', 'conception batiment'] },
  { category: 'renovation', keywords: ['renovation', 'rehabilitation', 'travaux de renovation', 'refaire maison'] },
  { category: 'aluminium_vitrerie', keywords: ['aluminium', 'vitre', 'vitrerie', 'fenetre aluminium', 'baie vitree'] },
  { category: 'solaire', keywords: ['energie solaire', 'panneau solaire', 'onduleur', 'installation solaire'] },
  { category: 'forage', keywords: ['forage', 'adduction eau', 'puits', 'pompage', 'eau de forage'] },
  { category: 'livraison', keywords: ['livraison moto', 'livreur', 'coursier', 'livrer colis', 'moto courier'] },
  { category: 'transport', keywords: ['transport', 'transport personne', 'transport marchandises', 'camion', 'taxi'] },
  { category: 'vulcanisation', keywords: ['vulcanisation', 'pneu', 'pneumatique', 'reparer pneu', 'chambre a air'] },
  { category: 'graphisme', keywords: ['graphisme', 'graphiste', 'identite visuelle', 'logo', 'affiche'] },
  { category: 'marketing_digital', keywords: ['marketing digital', 'community manager', 'reseaux sociaux', 'publicite en ligne'] },
  { category: 'redaction_traduction', keywords: ['redaction', 'traducteur', 'traduction', 'texte', 'interprete'] },
  { category: 'impression', keywords: ['impression', 'serigraphie', 'imprimerie', 'flyer', 'tshirt imprime'] },
  { category: 'formation', keywords: ['formation', 'cours particulier', 'tutorat', 'apprendre', 'enseignement'] },
  { category: 'evenementiel', keywords: ['evenement', 'organisation mariage', 'decor evenement', 'animation evenement'] },
  { category: 'sonorisation', keywords: ['sonorisation', 'animation', 'sono', 'dj', 'microphone'] },
  { category: 'maquillage', keywords: ['maquillage', 'maquilleur', 'maquilleuse', 'beauty artist'] },
  { category: 'serrurerie', keywords: ['serrurier', 'serrurerie', 'serrure', 'cle', 'ouvrir porte'] },
  { category: 'electromenager', keywords: ['electromenager', 'refrigerateur', 'machine a laver', 'four', 'appareil menager'] },
  { category: 'depannage_informatique', keywords: ['depannage informatique', 'pc en panne', 'ordinateur en panne', 'reparation pc'] },
  { category: 'installation_internet', keywords: ['internet', 'antenne', 'reseau domestique', 'wifi maison', 'installation reseau'] },
  { category: 'videosurveillance', keywords: ['videosurveillance', 'camera surveillance', 'alarme', 'cctv'] },
  { category: 'demenagement', keywords: ['demenagement', 'demander demenagement', 'manutention', 'transport meuble'] },
  { category: 'montage_meubles', keywords: ['montage meuble', 'assembler meuble', 'kit meuble', 'montage cuisine'] },
  { category: 'cuisine_a_domicile', keywords: ['cuisine a domicile', 'cuisinier a domicile', 'repas a domicile', 'chef a domicile'] },
  { category: 'garde_enfants', keywords: ['garde enfant', 'nounou', 'baby sitter', 'garderie'] },
  { category: 'aide_a_domicile', keywords: ['aide a domicile', 'assistant a domicile', 'aide personne', 'menage a domicile'] },
  { category: 'repassage', keywords: ['repassage', 'repasser', 'fer a repasser', 'linge repasse'] },
  { category: 'maintenance_groupes_electrogenes', keywords: ['groupe electrogene', 'generateur', 'maintenance generateur', 'depannage groupe'] },
  { category: 'autres_services', keywords: ['autre service', 'service divers', 'besoin non classe'] },
];

function normalize(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function inferCategory(description: string): string | null {
  return inferCategoryWithConfidence(description).category;
}

export function inferCategoryWithConfidence(description: string): { category: string | null; confidence: number } {
  const normalized = normalize(description);
  const matches = CATEGORY_KEYWORDS
    .map(({ category, keywords }) => {
      const matched = keywords.filter((keyword) => normalized.includes(keyword));
      return {
        category,
        matchedCount: matched.length,
        longestKeyword: Math.max(0, ...matched.map((keyword) => keyword.length)),
      };
    })
    .filter(({ matchedCount }) => matchedCount > 0)
    .sort((first, second) =>
      second.longestKeyword - first.longestKeyword ||
      second.matchedCount - first.matchedCount,
    );
  const best = matches[0];
  if (!best) return { category: null, confidence: 0 };
  const runnerUp = matches[1];
  const ambiguous = Boolean(runnerUp
    && best.longestKeyword === runnerUp.longestKeyword
    && best.matchedCount === runnerUp.matchedCount);
  const confidence = Math.max(0, Math.min(98,
    45 + best.longestKeyword * 2 + Math.min(best.matchedCount, 3) * 5 - (ambiguous ? 20 : 0),
  ));
  return { category: best.category, confidence };
}

@Injectable()
export class QualificationAgentService {
  constructor(
    private readonly customerRequests: CustomerRequestsService,
    private readonly config: ConfigService,
    private readonly executions: AgentExecutionsService,
  ) {}

  async qualify(clientId: string, input: QualificationAgentInput) {
    const explicitCategory = input.category?.trim();
    const inferred = inferCategoryWithConfidence(input.description ?? '');
    const category = explicitCategory || (inferred.confidence >= 60 ? inferred.category : null);
    const confidence = explicitCategory ? 100 : inferred.confidence;
    const city = input.city?.trim();
    const district = input.district?.trim();
    const neighborhood = input.neighborhood?.trim();
    const description = input.description?.trim();
    const missingFields: string[] = [];
    if (!category) missingFields.push('category');
    if (!city) missingFields.push('city');
    if (!description || description.length < 20) missingFields.push('description');
    if (missingFields.length) {
      await this.executions.record({
        agent: 'qualification',
        trigger: 'client',
        outcome: 'needs_information',
        confidence,
        automatic: true,
        details: { missingFieldCount: missingFields.length },
      });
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
    const mode = this.config.get<string>('AGENT_AUTOMATION_MODE', 'shadow');
    if (mode !== 'shadow' && mode !== 'auto') {
      throw new Error('AGENT_AUTOMATION_MODE doit être shadow ou auto.');
    }

    const request = await this.customerRequests.create(clientId, {
      category,
      city,
      district,
      neighborhood,
      description,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      requestedDate: input.requestedDate,
      contactPreference: input.contactPreference,
      contactPhone: input.contactPhone,
      requestType: input.requestType,
      organizationName: input.organizationName,
      requestedQuantity: input.requestedQuantity,
    }, { deferDistribution: true });
    const distribution = await this.customerRequests.autoDistributeForQualification(request.id, mode === 'auto');
    await this.executions.record({
      agent: 'qualification',
      trigger: 'client',
      outcome: 'completed',
      confidence,
      automatic: true,
      requestId: request.id,
      details: { inferredCategory: !explicitCategory },
    });
    await this.executions.record({
      agent: 'distribution',
      trigger: 'client',
      outcome: distribution.status === 'completed'
        ? 'completed'
        : distribution.status === 'no_match' ? 'no_match' : 'review_required',
      confidence: distribution.confidence ?? undefined,
      automatic: mode === 'auto' && distribution.status === 'completed',
      requestId: request.id,
      details: {
        mode,
        candidateCount: distribution.candidateCount,
        requestType: input.requestType ?? 'personal',
      },
    });
    return {
      status: 'ready' as const,
      request,
      qualification: { category, city, district, neighborhood, description, confidence },
      automation: { mode, distribution: distribution.status },
    };
  }
}
