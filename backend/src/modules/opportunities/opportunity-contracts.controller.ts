import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { OpportunityContractsService } from './opportunity-contracts.service.js';

function payload(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Objet JSON requis');
  return input as Record<string, unknown>;
}

@UseGuards(AdminGuard)
@Controller('opportunities/admin/company-prospects/:prospectId')
export class OpportunityContractsAdminController {
  constructor(private readonly contracts: OpportunityContractsService) {}

  @Get('agreements/:agreementId/contracts')
  list(@Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('agreementId', ParseUUIDPipe) agreementId: string) {
    return this.contracts.listAdmin(prospectId, agreementId);
  }

  @Get('contracts/:contractId/commission')
  getCommission(@Param('contractId', ParseUUIDPipe) contractId: string) {
    return this.contracts.getCommissionAdmin(contractId);
  }

  @Get('follow-ups/:followUpId/contract-groups')
  groups(@Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('followUpId', ParseUUIDPipe) followUpId: string) {
    return this.contracts.groups(prospectId, followUpId);
  }

  @Post('contracts/duplicates/check')
  duplicates(@Param('prospectId', ParseUUIDPipe) prospectId: string, @Body() input: unknown) {
    return this.contracts.findDuplicates(prospectId, payload(input));
  }

  @Post('agreements/:agreementId/contracts')
  create(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('agreementId', ParseUUIDPipe) agreementId: string, @Body() input: unknown) {
    return this.contracts.create(prospectId, agreementId, user.id, payload(input));
  }

  @Post('agreements/:agreementId/contracts/:contractId/review')
  review(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('agreementId', ParseUUIDPipe) agreementId: string, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.review(prospectId, agreementId, contractId, user.id, payload(input));
  }

  @Post('agreements/:agreementId/contracts/:contractId/invalidate')
  invalidate(@CurrentUser() user: AuthUser, @Param('prospectId', ParseUUIDPipe) prospectId: string, @Param('agreementId', ParseUUIDPipe) agreementId: string, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.invalidate(prospectId, agreementId, contractId, user.id, payload(input));
  }

  @Post('contracts/:contractId/commission/validate')
  validateCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.validateCommission(contractId, user.id, payload(input));
  }

  @Post('contracts/:contractId/commission/pay')
  payCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.payCommission(contractId, user.id, payload(input));
  }

  @Post('contracts/:contractId/commission/correct')
  correctCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.correctCommission(contractId, user.id, payload(input));
  }

  @Post('contracts/:contractId/commission/dispute')
  disputeCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.disputeCommission(contractId, user.id, payload(input));
  }

  @Post('contracts/:contractId/commission/cancel')
  cancelCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.cancelCommission(contractId, user.id, payload(input));
  }
}

@Controller('opportunities/contracts')
export class OpportunityContractsController {
  constructor(private readonly contracts: OpportunityContractsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.contracts.listMine(user.id);
  }

  @Get(':contractId/commission')
  getCommission(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string) {
    return this.contracts.getCommission(contractId, user.id);
  }

  @Post(':contractId/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('contractId', ParseUUIDPipe) contractId: string, @Body() input: unknown) {
    return this.contracts.confirm(contractId, user.id, payload(input));
  }
}
