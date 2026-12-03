import { createZodDto } from 'nestjs-zod';
import { investorNotificationPreferenceQuerySchema } from '@investment-platform/contracts/investorNotificationPreference';

// GET /api/investor-notification-preference?type=investment_renewal
//   &isEnabled=true&page=1&limit=10&sortBy=type&sortOrder=asc
// Query string validated by ZodValidationPipe via @Query() decorator.
export class InvestorNotificationPreferenceQueryDto extends createZodDto(
  investorNotificationPreferenceQuerySchema,
) {}
