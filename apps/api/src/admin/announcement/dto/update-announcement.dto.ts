import { createZodDto } from 'nestjs-zod';
import { announcementUpdateInputSchema } from '@investment-platform/contracts/announcement';

// PATCH /api/admin/announcement/:id — every field optional.
// The shared schema lives in packages/contracts/src/announcement.ts.
export class UpdateAnnouncementDto extends createZodDto(
    announcementUpdateInputSchema,
) { }
