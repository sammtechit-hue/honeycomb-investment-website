import { Module } from '@nestjs/common';
import { InvestmentRenewalRequestController } from './investment-renewal-request.controller';
import { InvestmentRenewalRequestService } from './investment-renewal-request.service';

@Module({
  controllers: [InvestmentRenewalRequestController],
  providers: [InvestmentRenewalRequestService]
})
export class InvestmentRenewalRequestModule {}
