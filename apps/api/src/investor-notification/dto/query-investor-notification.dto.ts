import { createZodDto } from 'nestjs-zod';
import { investorNotificationQuerySchema } from '@investment-platform/contracts/investorNotification';

// GET /api/investor-notification?search=profit&type=monthly_profit_cycle_generated
//   &isRead=false&page=1&limit=10&sortBy=createdAt&sortOrder=desc
// Query string validated by ZodValidationPipe via @Query() decorator.
export class InvestorNotificationQueryDto extends createZodDto(
  investorNotificationQuerySchema,
) {}
