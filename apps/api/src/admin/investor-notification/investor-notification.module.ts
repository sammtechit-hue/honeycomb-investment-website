import { Module } from '@nestjs/common';
import { InvestorNotificationService } from './investor-notification.service';
import { InvestorNotificationController } from './investor-notification.controller';

@Module({
  providers: [InvestorNotificationService],
  controllers: [InvestorNotificationController],
})
export class InvestorNotificationModule {}
