import { Module } from '@nestjs/common';
import { InvestorNotificationPreferenceController } from './investor-notification-preference.controller';
import { InvestorNotificationPreferenceService } from './investor-notification-preference.service';

@Module({
  controllers: [InvestorNotificationPreferenceController],
  providers: [InvestorNotificationPreferenceService],
})
export class InvestorNotificationPreferenceModule {}
