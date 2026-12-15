import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AssistantService, type AssistantTask } from './assistant.service.js';
import { UsersService } from '../users/users.service.js';

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService, private readonly usersService: UsersService) {}

  @Post('generate')
  generate(@CurrentUser() user: AuthUser, @Body() body: { task: AssistantTask; input: string; language?: 'fr' | 'en'; context?: string }) {
    if (user.role !== 'artisan') throw new BadRequestException('Assistant réservé aux artisans');
    if (!body.input?.trim()) throw new BadRequestException('Décrivez votre besoin pour commencer');
    return this.assistant.generate(body);
  }

  @Post('suggest-admin-reply')
  suggestAdminReply(@CurrentUser() user: AuthUser, @Body() body: { input?: string; context?: string; language?: 'fr' | 'en' }) {
    if (user.role !== 'admin') throw new ForbiddenException('Cette suggestion est réservée à l’administration.');
    if (!body.input?.trim() && !body.context?.trim()) throw new BadRequestException('Ajoutez le contexte de la réponse à préparer.');
    return this.assistant.generate({
      task: 'reponse_admin',
      input: (body.input?.trim() || 'Rédige une réponse adaptée au contexte, sans l’envoyer.').slice(0, 3000),
      context: body.context?.slice(0, 2000),
      language: body.language,
    });
  }

  @Post('suggest-client-request')
  suggestClientRequest(@CurrentUser() user: AuthUser, @Body() body: { description: string; category?: string; city?: string; district?: string; neighborhood?: string; budgetMin?: number; budgetMax?: number; requestType?: 'personal' | 'business'; organizationName?: string; requestedQuantity?: number; language?: 'fr' | 'en' }) {
    if (user.role !== 'client') throw new BadRequestException('La suggestion pour décrire un besoin est réservée aux clients. Les artisans peuvent préparer une réponse depuis Opportunités.');
    if (!body.description?.trim()) throw new BadRequestException('Saisissez une première description pour obtenir une suggestion');
    const context = [
      body.category ? `Métier : ${body.category}` : '',
      body.city ? `Ville : ${body.city}` : '',
      body.district ? `Arrondissement : ${body.district}` : '',
      body.neighborhood ? `Quartier : ${body.neighborhood}` : '',
      body.budgetMin !== undefined || body.budgetMax !== undefined ? `Budget communiqué : ${body.budgetMin ?? 0} à ${body.budgetMax ?? 'non précisé'} FCFA` : '',
      body.requestType === 'business' ? 'Type : demande professionnelle B2B' : '',
      body.organizationName ? `Organisation : ${body.organizationName}` : '',
      body.requestedQuantity ? `Quantité : ${body.requestedQuantity}` : '',
    ].filter(Boolean).join('\n');
    return this.assistant.generate({ task: 'demande_client', input: body.description.slice(0, 3000), context, language: body.language });
  }

  @Post('suggest-opportunity-reply')
  async suggestOpportunityReply(@CurrentUser() user: AuthUser, @Body() body: { description: string; category: string; city: string; neighborhood?: string | null; budgetMin?: number | null; budgetMax?: number | null; requestedDate?: string | null; language?: 'fr' | 'en' }) {
    if (user.role !== 'artisan') throw new BadRequestException('Cette suggestion est réservée aux artisans');
    if (!body.description?.trim() || !body.category?.trim() || !body.city?.trim()) {
      throw new BadRequestException('La demande client est incomplète');
    }
    const artisan = await this.usersService.findById(user.id);
    const context = [
      artisan?.name ? `Signe la réponse avec ce prénom/nom : ${artisan.name}` : '',
      `Métier demandé : ${body.category}`,
      `Ville : ${body.city}`,
      body.neighborhood ? `Quartier : ${body.neighborhood}` : '',
      body.budgetMin !== null && body.budgetMin !== undefined || body.budgetMax !== null && body.budgetMax !== undefined
        ? `Budget client : ${body.budgetMin ?? 0} à ${body.budgetMax ?? 'non précisé'} FCFA`
        : '',
      body.requestedDate ? `Date souhaitée : ${body.requestedDate}` : '',
    ].filter(Boolean).join('\n');
    return this.assistant.generate({ task: 'reponse_opportunite', input: body.description.slice(0, 3000), context, language: body.language });
  }

  @Post('suggest-text')
  suggestText(@CurrentUser() user: AuthUser, @Body() body: { task: 'listing_description' | 'service_description' | 'institution_resource' | 'institution_program'; input: string; context?: string; language?: 'fr' | 'en' }) {
    const artisanTasks = ['listing_description', 'service_description'];
    const institutionTasks = ['institution_resource', 'institution_program'];
    const allowed = user.role === 'artisan'
      ? artisanTasks.includes(body.task)
      : user.role === 'institution' && institutionTasks.includes(body.task);
    if (!allowed) {
      throw new BadRequestException('Cette suggestion n’est pas disponible pour votre rôle.');
    }
    if (!body.input?.trim()) throw new BadRequestException('Saisissez quelques informations avant de demander une suggestion.');
    return this.assistant.generate({ ...body, input: body.input.slice(0, 3000), context: body.context?.slice(0, 2000) });
  }

  @Post('generate-image')
  @UseInterceptors(FileInterceptor('referenceImage', { limits: { fileSize: 5 * 1024 * 1024 } }))
  generateImage(@CurrentUser() user: AuthUser, @Body() body: { prompt: string; style?: string; language?: 'fr' | 'en' }, @UploadedFile() referenceImage?: Express.Multer.File) {
    if (user.role !== 'artisan') throw new BadRequestException('Assistant réservé aux artisans');
    if (referenceImage && !['image/jpeg', 'image/png', 'image/webp'].includes(referenceImage.mimetype)) {
      throw new BadRequestException('Image de référence invalide (JPG, PNG ou WebP)');
    }
    return this.assistant.generateImage({ ...body, userId: user.id, referenceImage });
  }

  @Post('analyze-photo')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  analyzePhoto(@CurrentUser() user: AuthUser, @Body('language') language: 'fr' | 'en' = 'fr', @Body('declaredTrade') declaredTrade = '', @UploadedFile() photo?: Express.Multer.File) {
    if (user.role !== 'artisan') throw new BadRequestException('Assistant réservé aux artisans');
    if (!photo || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimetype)) {
      throw new BadRequestException('Ajoutez une photo JPG, PNG ou WebP (5 Mo maximum).');
    }
    return this.assistant.analyzeArtisanPhoto(photo, declaredTrade, language);
  }

  @Get('image-quota')
  imageQuota(@CurrentUser() user: AuthUser) {
    if (user.role !== 'artisan') throw new BadRequestException('Assistant réservé aux artisans');
    return this.assistant.getImageQuota(user.id);
  }
}
