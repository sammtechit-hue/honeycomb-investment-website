import { createZodDto } from 'nestjs-zod';
import { investmentRenewalRequestQuerySchema } from '@investment-platform/contracts/investmentRenewalRequest';

// GET /api/investment-renewal-request?search=&status=pending&investmentId=
//   &page=1&limit=10&sortBy=createdAt&sortOrder=desc
// Query string validated by ZodValidationPipe via @Query() decorator.
export class InvestmentRenewalRequestQueryDto extends createZodDto(
  investmentRenewalRequestQuerySchema,
) {}
