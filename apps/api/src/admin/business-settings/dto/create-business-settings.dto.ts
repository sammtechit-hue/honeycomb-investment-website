import { createZodDto } from 'nestjs-zod';
import { businessSettingsCreateInputSchema } from '@investment-platform/contracts/business-settings';

// POST /api/admin/business-settings - body { "rate": 10, "setcycleday": 10, "countingStartAfterDays": 3, "notificationTemplates": { "investment_renewal": { "title": "...", "message": "..." } }, "label": "..." }.
// `notificationTemplates` defaults to DEFAULT_NOTIFICATION_TEMPLATES when omitted.
// See packages/contracts/src/business-settings.ts for the shared source of truth.
export class CreateBusinessSettingsDto extends createZodDto(
    businessSettingsCreateInputSchema,
) { }
