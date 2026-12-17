import { BadRequestException, Body, Controller, Header, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { AdminAdvisorService } from './admin-advisor.service.js';

@Controller('agents/admin-advisor')
@UseGuards(AdminGuard)
export class AdminAdvisorController {
  constructor(private readonly advisor: AdminAdvisorService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  answer(@Body() input: unknown) {
    if (!input || typeof input !== 'object' || !('question' in input)) throw new BadRequestException('Question requise');
    return this.advisor.answer(input.question);
  }
}
