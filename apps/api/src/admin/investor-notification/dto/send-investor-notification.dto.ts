import { createZodDto } from 'nestjs-zod';
import { adminSendInvestorNotificationInputSchema } from '@investment-platform/contracts/adminInvestorNotification';

// POST /api/admin/investor-notification — body
// { investorIds: string[], title: string, message?: string, clickLink?: string }
// One notification is written per selected investor.
// Contract: packages/contracts/src/adminInvestorNotification.ts
export class SendInvestorNotificationDto extends createZodDto(
  adminSendInvestorNotificationInputSchema,
) {}
