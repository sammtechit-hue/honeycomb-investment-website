import { createZodDto } from 'nestjs-zod';
import { announcementQuerySchema } from '@investment-platform/contracts/announcement';

// GET /api/admin/announcement?search=&status=published&priority=urgent&isPinned=true&page=1&limit=10&sortBy=createdAt&sortOrder=desc
// Query string validated by ZodValidationPipe via @Query() decorator.
export class AnnouncementQueryDto extends createZodDto(
  announcementQuerySchema,
) {}
