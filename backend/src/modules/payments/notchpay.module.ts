import { Module } from '@nestjs/common';
import { NotchPayService } from './notchpay.service.js';

@Module({
  providers: [NotchPayService],
  exports: [NotchPayService],
})
export class NotchPayModule {}
