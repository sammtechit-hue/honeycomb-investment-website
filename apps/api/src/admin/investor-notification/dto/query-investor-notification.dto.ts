import { createZodDto } from 'nestjs-zod';
import { adminInvestorNotificationQuerySchema } from '@investment-platform/contracts/adminInvestorNotification';

// GET /api/admin/investor-notification?search=profit&type=investor_selected_notification
//   &isRead=false&investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
// Query string validated by ZodValidationPipe via @Query() decorator.
// Contract: packages/contracts/src/adminInvestorNotification.ts
export class InvestorNotificationQueryDto extends createZodDto(
  adminInvestorNotificationQuerySchema,
) {}
