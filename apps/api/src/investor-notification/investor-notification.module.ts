import { Module } from '@nestjs/common';
import { InvestorNotificationController } from './investor-notification.controller';
import { InvestorNotificationService } from './investor-notification.service';

@Module({
  controllers: [
    InvestorNotificationController,
  ],
  providers: [InvestorNotificationService],
  exports: [InvestorNotificationService],
})
export class InvestorNotificationModule {}
