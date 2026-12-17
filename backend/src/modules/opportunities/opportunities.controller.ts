import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, RawBody } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { OpportunitiesService } from './opportunities.service.js';
import { OpportunityAlertsService } from './opportunity-alerts.service.js';
import { Public } from '../auth/public.decorator.js';
import type { WhatsAppWebhookHeaders } from '../whatsapp/whatsapp.service.js';
import { ProspectingWhatsAppService } from '../whatsapp/prospecting-whatsapp.service.js';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly service: OpportunitiesService, private readonly alerts: OpportunityAlertsService, private readonly prospectingWhatsApp: ProspectingWhatsAppService) {}

  private admin(user: AuthUser, write = false) {
    if (!(write ? ['admin', 'editor'] : ['admin', 'editor', 'viewer']).includes(user.role)) throw new ForbiddenException('Accès réservé à l’administration');
  }

  private artisan(user: AuthUser) {
    if (user.role !== 'artisan') throw new ForbiddenException('Accès réservé aux artisans');
  }

  private offset(value?: string) {
    const number = Number(value ?? 0);
    if (!Number.isInteger(number) || number < 0 || number > 100000) throw new BadRequestException('Pagination invalide');
    return number;
  }

  private payload(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Objet JSON requis');
    return value as Record<string, unknown>;
  }

  @Get('config')
  config() { return this.service.configuration(); }

  @Get('preferences')
  preferences(@CurrentUser() user: AuthUser) { this.artisan(user); return this.service.preferences(user.id); }

  @Patch('preferences')
  savePreferences(@CurrentUser() user: AuthUser, @Body() body: Record<string, unknown>) {
    this.artisan(user); return this.service.savePreferences(user.id, this.payload(body));
  }

  @Get('admin/dashboard')
  async dashboard(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('period') period?: string,
  ) {
    this.admin(user); return { ...await this.service.dashboard(), deliveries: await this.alerts.report(status, period) };
  }

  @Public()
  @Get('whatsapp/webhook')
  verifyWhatsAppWebhook(@Query('hub.mode') mode: unknown, @Query('hub.verify_token') token: unknown, @Query('hub.challenge') challenge: unknown) {
    return this.prospectingWhatsApp.verifySubscription(mode, token, challenge);
  }

  @Public()
  @Post('whatsapp/webhook')
  @HttpCode(200)
  async whatsappWebhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: WhatsAppWebhookHeaders,
    @RawBody() rawBody?: Buffer,
  ) {
    const entries = Array.isArray(body?.entry) ? body.entry : [];
    const changes = entries.flatMap((entry: unknown) => {
      if (!entry || typeof entry !== 'object' || !('changes' in entry) || !Array.isArray(entry.changes)) return [];
      return entry.changes;
    });
    const values = changes.flatMap((change: unknown) => {
      if (!change || typeof change !== 'object' || !('value' in change) || !change.value || typeof change.value !== 'object' || Array.isArray(change.value)) return [];
      return [change.value as Record<string, unknown>];
    });
    const hasMessages = values.some((value) => Array.isArray(value.messages) && value.messages.length > 0);
    const hasStatuses = values.some((value) => Array.isArray(value.statuses) && value.statuses.length > 0);
    if (hasMessages) await this.prospectingWhatsApp.receive(body, headers, rawBody);
    if (hasStatuses || !hasMessages) return this.alerts.handleWhatsAppWebhook(body, headers, rawBody);
    return { success: true, updated: 0 };
  }

  @Get('admin/notices')
  adminList(@CurrentUser() user: AuthUser, @Query('skip') skip?: string, @Query('scope') scope?: string) {
    this.admin(user);
    if (scope !== undefined && scope !== 'actionable' && scope !== 'other') throw new BadRequestException('Filtre des avis invalide');
    return this.service.list(true, this.offset(skip), undefined, scope);
  }

  @Post('admin/collect')
  collect(@CurrentUser() user: AuthUser) { this.admin(user, true); return this.service.queueCollection(); }

  @Post('admin/dispatch')
  dispatch(@CurrentUser() user: AuthUser) { this.admin(user, true); return this.alerts.dispatch(); }

  @Post('admin/notices')
  create(@CurrentUser() user: AuthUser, @Body() body: Record<string, unknown>) {
    this.admin(user, true); return this.service.createManual(this.payload(body));
  }

  @Post('admin/notices/:id/analyze')
  analyze(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.admin(user, true); return this.service.analyze(id);
  }

  @Post('admin/notices/:id/publish')
  publish(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    this.admin(user, true); return this.service.publish(id, user.id, this.payload(body));
  }

  @Post('admin/notices/:id/archive')
  archive(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.admin(user, true); return this.service.archive(id);
  }

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query('skip') skip?: string) {
    await this.service.assertNoticeViewer(user.id); return this.service.list(false, this.offset(skip), user.id);
  }

  @Get(':id')
  async detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.service.assertNoticeViewer(user.id); await this.service.assertCanView(id, user.id); return this.service.get(id);
  }

  @Get(':id/groups')
  async groups(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    if (user.role === 'company') {
      const viewer = await this.service.assertNoticeViewer(user.id);
      if (viewer.role !== 'company') throw new ForbiddenException('Accès réservé aux comptes autorisés');
    } else {
      await this.service.assertEligible(user.id);
    }
    return this.service.groups(id, user.id);
  }

  @Get(':id/recommendations')
  async recommendations(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recommendations(id, user.id);
  }

  @Post(':id/groups')
  createGroup(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    return this.service.createGroup(id, user.id, this.payload(body));
  }

  @Post('groups/:id/join')
  join(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.joinGroup(id, user.id);
  }

  @Post('groups/:id/recommendations/:artisanId/invite')
  inviteRecommendation(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('artisanId', ParseUUIDPipe) artisanId: string,
  ) {
    return this.service.inviteRecommendation(id, artisanId, user.id);
  }

  @Post('groups/:id/recommendations/:artisanId/reject')
  rejectRecommendation(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('artisanId', ParseUUIDPipe) artisanId: string,
  ) {
    return this.service.rejectRecommendation(id, artisanId, user.id);
  }

  @Post('groups/:id/members/:memberId')
  review(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string, @Body() body: { accept?: boolean }) {
    const accept = this.payload(body).accept;
    if (typeof accept !== 'boolean') throw new BadRequestException('Décision invalide');
    return this.service.reviewMember(id, memberId, user.id, accept);
  }

  @Post('groups/:id/close')
  close(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.artisan(user); return this.service.closeGroup(id, user.id);
  }

  @Post('groups/:id/leave')
  leave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.artisan(user); return this.service.leaveGroup(id, user.id);
  }
}
