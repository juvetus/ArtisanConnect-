import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { Public } from '../auth/public.decorator.js';
import { TrainingService } from './training.service.js';

@Controller('training-videos')
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @Public()
  @Get()
  published() { return this.training.listPublished(); }

  @UseGuards(AdminGuard)
  @Get('admin')
  list() { return this.training.listAdmin(); }

  @UseGuards(AdminGuard)
  @Post('admin')
  create(@Body() body: unknown) { return this.training.create(body); }

  @UseGuards(AdminGuard)
  @Patch('admin/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.training.update(id, body); }

  @UseGuards(AdminGuard)
  @Delete('admin/:id')
  remove(@Param('id', ParseUUIDPipe) id: string) { return this.training.remove(id); }
}
