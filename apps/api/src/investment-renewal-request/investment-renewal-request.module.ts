import { Module } from '@nestjs/common';
import { InvestmentRenewalRequestService } from './investment-renewal-request.service';
import { InvestmentRenewalRequestController } from './investment-renewal-request.controller';

@Module({
  providers: [InvestmentRenewalRequestService],
  controllers: [InvestmentRenewalRequestController]
})
export class InvestmentRenewalRequestModule {}
