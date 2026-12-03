import { createZodDto } from 'nestjs-zod';
import { runRenewalRemindersInputSchema } from '@investment-platform/contracts/investorNotification';

// POST /api/admin/investor-notification/renewal-reminders/run
// Body: { today?: "YYYY-MM-DD", dryRun?: boolean }
// Body validated by ZodValidationPipe via @Body() decorator.
export class RunRenewalRemindersDto extends createZodDto(
  runRenewalRemindersInputSchema,
) {}
