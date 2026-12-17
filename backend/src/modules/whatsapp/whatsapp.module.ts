import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArtisanSourceLead } from '../../entities/artisan-source-lead.entity.js';
import { ProspectingWhatsAppMessage } from '../../entities/prospecting-whatsapp-message.entity.js';
import { WhatsAppService } from './whatsapp.service.js';
import { ProspectingWhatsAppController } from './prospecting-whatsapp.controller.js';
import { ProspectingWhatsAppService } from './prospecting-whatsapp.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ArtisanSourceLead, ProspectingWhatsAppMessage])],
  controllers: [ProspectingWhatsAppController],
  providers: [WhatsAppService, ProspectingWhatsAppService],
  exports: [WhatsAppService, ProspectingWhatsAppService],
})
export class WhatsAppModule {}