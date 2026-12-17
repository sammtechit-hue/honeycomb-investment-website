import { createZodDto } from 'nestjs-zod';
import { announcementCreateInputSchema } from '@investment-platform/contracts/announcement';

// POST /api/admin/announcement — validated against the shared source of truth.
// See packages/contracts/src/announcement.ts for the schema.
export class CreateAnnouncementDto extends createZodDto(
  announcementCreateInputSchema,
) {}
