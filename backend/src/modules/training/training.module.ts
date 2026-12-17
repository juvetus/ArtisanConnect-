import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrainingVideo } from '../../entities/training-video.entity.js';
import { TrainingController } from './training.controller.js';
import { TrainingService } from './training.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([TrainingVideo])],
  controllers: [TrainingController],
  providers: [TrainingService],
})
export class TrainingModule {}
