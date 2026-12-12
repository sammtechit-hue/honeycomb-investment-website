import { createZodDto } from 'nestjs-zod';
import { investmentRenewalRequestUpdateInputSchema } from '@investment-platform/contracts/investmentRenewalRequest';

// PATCH /api/admin/investment-renewal-request/:id — approve or reject a
// pending renewal request (see packages/contracts/src/investmentRenewalRequest.ts).
//
// Example (approve and merge the requested months into the investment):
// PATCH /api/admin/investment-renewal-request/:id
// {
//   "status": "approved"
// }
export class UpdateInvestmentRenewalRequestDto extends createZodDto(
  investmentRenewalRequestUpdateInputSchema,
) {}
