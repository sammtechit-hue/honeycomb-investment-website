import { createZodDto } from 'nestjs-zod';
import { investmentRenewalRequestCreateInputSchema } from '@investment-platform/contracts/investmentRenewalRequest';

// POST /api/investment-renewal-request — validated against the shared contract.
// See packages/contracts/src/investmentRenewalRequest.ts for the source of truth.
export class CreateInvestmentRenewalRequestDto extends createZodDto(
  investmentRenewalRequestCreateInputSchema,
) {}
