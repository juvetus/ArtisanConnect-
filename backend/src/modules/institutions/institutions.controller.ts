import { BadRequestException, Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, Res, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import type { InstitutionGeography } from './institution-geography.js';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { InstitutionGuard } from './institution.guard.js';
import { ArtisanGuard } from './artisan.guard.js';
import { InstitutionsService } from './institutions.service.js';
import { StorageService } from '../storage/storage.service.js';
import { Public } from '../auth/public.decorator.js';
import { PdfService } from '../reports/pdf.service.js';

@Controller('institutions')
export class InstitutionsController {
  constructor(
    private readonly service: InstitutionsService,
    private readonly storage: StorageService,
    private readonly pdfService: PdfService,
  ) {}

  @Public()
  @Get('partners')
  partners() { return this.service.listPartners(); }

  @Public()
  @Post('partnership-requests')
  createPartnershipRequest(@Body() body: {
    organizationName: string;
    contactName: string;
    email: string;
    phone?: string;
    city?: string;
    district?: string;
    message: string;
  }) {
    return this.service.createPartnershipRequest(body);
  }

  @UseGuards(InstitutionGuard)
  @Post('upload-media')
  @UseInterceptors(FilesInterceptor('files', 5, { limits: { fileSize: 25 * 1024 * 1024 } }))
  async uploadMedia(@UploadedFiles() files?: Express.Multer.File[]) {
    if (!files?.length) throw new BadRequestException('Au moins un fichier est requis');
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf'].includes(file.mimetype))) {
      throw new BadRequestException('Format non accepté (JPG, PNG, WebP, GIF, MP4, WebM, MOV ou PDF)');
    }
    if (!this.storage.isEnabled()) throw new BadRequestException('Le stockage Cloudinary doit être configuré.');
    const uploads = await Promise.all(files.map((file) => this.storage.uploadBuffer(file.buffer, file.mimetype.startsWith('video/') ? 'artisanconnect/institutions/videos' : file.mimetype === 'application/pdf' ? 'artisanconnect/institutions/pdfs' : 'artisanconnect/institutions/images', file.mimetype.startsWith('video/') ? 'video' : file.mimetype === 'application/pdf' ? 'raw' : 'image')));
    return {
      imageUrls: uploads.filter((_, index) => files[index].mimetype.startsWith('image/')).map((upload) => upload.url),
      videoUrls: uploads.filter((_, index) => files[index].mimetype.startsWith('video/')).map((upload) => upload.url),
      pdfUrls: uploads.filter((_, index) => files[index].mimetype === 'application/pdf').map((upload) => upload.url),
    };
  }

  @UseGuards(ArtisanGuard)
  @Post('formalizations/upload-documents')
  @UseInterceptors(FilesInterceptor('files', 5, { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadFormalizationDocuments(@UploadedFiles() files?: Express.Multer.File[]) {
    if (!files?.length) throw new BadRequestException('Au moins un justificatif est requis');
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype))) {
      throw new BadRequestException('Format non accepté (JPG, PNG, WebP ou PDF)');
    }
    if (!this.storage.isEnabled()) throw new BadRequestException('Le stockage Cloudinary doit être configuré.');
    const uploads = await Promise.all(files.map((file) => this.storage.uploadBuffer(file.buffer, 'artisanconnect/formalizations', file.mimetype === 'application/pdf' ? 'raw' : 'image')));
    return { documentUrls: uploads.map((upload) => upload.url) };
  }

  @UseGuards(ArtisanGuard)
  @Get('resources')
  resources() { return this.service.listResources(); }

  @UseGuards(ArtisanGuard)
  @Get('programs')
  programs() { return this.service.listPrograms(); }

  @UseGuards(InstitutionGuard)
  @Get('my-resources')
  myResources(@CurrentUser() user: AuthUser) { return this.service.listMyResources(user.id); }

  @UseGuards(InstitutionGuard)
  @Get('my-programs')
  myPrograms(@CurrentUser() user: AuthUser) { return this.service.listMyPrograms(user.id); }

  @UseGuards(InstitutionGuard)
  @Post('resources')
  createResource(@CurrentUser() user: AuthUser, @Body() body: { title: string; description: string; type: 'training' | 'guide' | 'template'; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) {
    return this.service.createResource(user.id, body);
  }

  @UseGuards(InstitutionGuard)
  @Post('programs')
  createProgram(@CurrentUser() user: AuthUser, @Body() body: { title: string; description: string; type: 'training' | 'support' | 'funding' | 'grant'; eligibility?: string; budget?: number; interventionZone?: string; startDate?: string; endDate?: string; objectives?: string; targetBeneficiaries?: string; impactIndicators?: string[]; imageUrls?: string[]; videoUrls?: string[]; pdfUrls?: string[] }) {
    return this.service.createProgram(user.id, body);
  }

  @UseGuards(InstitutionGuard)
  @Patch('resources/:id')
  updateResource(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: Partial<{ title: string; description: string; type: 'training' | 'guide' | 'template'; theme: string; contentUrl?: string; imageUrls?: string[]; videoUrls?: string[] }>,
  ) {
    return this.service.updateResource(user.id, id, body);
  }

  @UseGuards(InstitutionGuard)
  @Patch('programs/:id')
  updateProgram(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: Partial<{
      title: string;
      description: string;
      type: 'training' | 'support' | 'funding' | 'grant';
      eligibility?: string;
      budget?: number;
      interventionZone?: string;
      startDate?: string;
      endDate?: string;
      objectives?: string;
      targetBeneficiaries?: string;
      impactIndicators?: string[];
      imageUrls?: string[];
      videoUrls?: string[];
      status?: 'active' | 'closed';
    }>,
  ) {
    return this.service.updateProgram(user.id, id, body);
  }

  @UseGuards(InstitutionGuard)
  @Delete('resources/:id')
  deleteResource(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteResource(user.id, id);
  }

  @UseGuards(InstitutionGuard)
  @Delete('programs/:id')
  deleteProgram(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteProgram(user.id, id);
  }

  @UseGuards(InstitutionGuard)
  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser, @Query() filters: InstitutionGeography) { return this.service.dashboard(user.id, filters); }

  @UseGuards(InstitutionGuard)
  @Get('impact')
  impact(
    @CurrentUser() user: AuthUser,
    @Query() filters: InstitutionGeography,
    @Query('period') period?: string,
  ) {
    return this.service.impact(user.id, filters, period);
  }

  @UseGuards(InstitutionGuard)
  @Get('comparison')
  comparison(
    @CurrentUser() user: AuthUser,
    @Query('zones') zones?: string,
  ) {
    const zoneList = zones?.split(',').map((zone) => zone.trim()).filter(Boolean) ?? [];
    if (!zoneList.length) throw new BadRequestException('Au moins une zone est requise');
    return this.service.comparison(user.id, zoneList);
  }

  @UseGuards(InstitutionGuard)
  @Get('geography')
  geography() { return this.service.geographyOptions(); }

  @UseGuards(InstitutionGuard)
  @Get('artisans')
  artisans(@Query() filters: InstitutionGeography) { return this.service.listArtisans(filters); }

  @UseGuards(InstitutionGuard)
  @Get('formalizations')
  formalizations(@CurrentUser() user: AuthUser) { return this.service.listFormalizations(user.id); }

  @Get('formalizations/me')
  myFormalization(@CurrentUser() user: AuthUser) { return this.service.getMyFormalization(user.id); }

  @UseGuards(ArtisanGuard)
  @Patch('formalizations/me/documents')
  updateMyFormalizationDocuments(@CurrentUser() user: AuthUser, @Body('documentUrls') documentUrls: string[]) {
    return this.service.updateMyFormalizationDocuments(user.id, documentUrls);
  }

  @Post('formalizations')
  submitFormalization(@CurrentUser() user: AuthUser, @Body() body: { businessName: string; registrationNumber?: string; taxId?: string; documentsUrl?: string }) {
    return this.service.submitFormalization(user.id, body);
  }

  @UseGuards(InstitutionGuard)
  @Patch('formalizations/:id/status')
  review(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { status: 'submitted' | 'in_review' | 'approved' | 'rejected'; notes?: string }) {
    return this.service.reviewFormalization(user.id, id, body.status, body.notes);
  }

  @UseGuards(InstitutionGuard)
  @Get('report.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="artisanconnect-rapport.csv"')
  report(@CurrentUser() user: AuthUser, @Query() filters: InstitutionGeography) { return this.service.csvReport(user.id, filters); }

  @UseGuards(InstitutionGuard)
  @Get('report.xlsx')
  async reportExcel(
    @CurrentUser() user: AuthUser,
    @Query() filters: InstitutionGeography,
    @Res() response: Response,
  ) {
    const buffer = await this.service.excelReport(user.id, filters);
    response.set({
      'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
      'Content-Disposition': 'attachment; filename="rapport-institution.xls"',
    });
    response.end(buffer);
  }

  @UseGuards(InstitutionGuard)
  @Get('report.pdf')
  async reportPdf(
    @CurrentUser() user: AuthUser,
    @Query() filters: InstitutionGeography,
    @Res() response: Response,
  ) {
    const impact = await this.service.impact(user.id, filters, 'month');
    const buffer = await this.pdfService.institutionReport({
      stats: impact.stats,
      history: impact.history,
    });
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="rapport-institution.pdf"',
    });
    response.end(buffer);
  }
}