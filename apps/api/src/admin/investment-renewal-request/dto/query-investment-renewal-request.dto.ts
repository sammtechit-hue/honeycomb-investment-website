import { createZodDto } from 'nestjs-zod';
import { investmentRenewalRequestQuerySchema } from '@investment-platform/contracts/investmentRenewalRequest';

// GET /api/admin/investment-renewal-request?search=&status=&investmentId=
//   &investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
export class InvestmentRenewalRequestQueryDto extends createZodDto(
  investmentRenewalRequestQuerySchema,
) {}
