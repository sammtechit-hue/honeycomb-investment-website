import { Module } from '@nestjs/common';
import { AdminNotificationService } from './admin-notification.service';
import { AdminNotificationController } from './admin-notification.controller';
import { InvestorNotificationModule } from '../../investor-notification/investor-notification.module';

@Module({
  imports: [InvestorNotificationModule],
  providers: [AdminNotificationService],
  controllers: [AdminNotificationController]
})
export class AdminNotificationModule {}
