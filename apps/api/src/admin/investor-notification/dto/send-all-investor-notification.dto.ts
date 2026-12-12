import { createZodDto } from 'nestjs-zod';
import { adminSendAllInvestorNotificationInputSchema } from '@investment-platform/contracts/adminInvestorNotification';

// POST /api/admin/investor-notification/all — body
// { title: string, message?: string, clickLink?: string }
// One notification is written for every investor on the platform.
// Contract: packages/contracts/src/adminInvestorNotification.ts
export class SendAllInvestorNotificationDto extends createZodDto(
  adminSendAllInvestorNotificationInputSchema,
) {}
