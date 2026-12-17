import { z } from 'zod';
import {
  dateSchema,
  fileUrlSchema,
  limitValidationSchema,
  pageValidationSchema,
  queryBooleanSchema,
  searchValidationSchema,
  sortOrderSchema,
  uuidSchema,
} from './common.js';


// Mirrors Prisma `AnnouncementStatus` enum
export const announcementStatusSchema = z.enum([
  'draft', // admin likhche, investor dekhte pay na
  'published', // investor-ra dekhte pay (publishedAt <= now, expiresAt na hole)
  'archived', // admin shoriye felse, history-te thake
]);

// Mirrors Prisma `AnnouncementPriority` enum
export const announcementPrioritySchema = z.enum([
  'normal',
  'important',
  'urgent',
]);

// ============================================================================
// Base Announcement Schema
// ============================================================================
// Kept as a ZodObject so the update schema can call `.partial()`.
// ============================================================================

const announcementBaseSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(200, 'Title cannot exceed 200 characters'),

  body: z
    .string({ required_error: 'Body is required' })
    .trim()
    .min(1, 'Body cannot be empty')
    .max(10000, 'Body cannot exceed 10000 characters'),

  priority: announcementPrioritySchema.default('normal'),
  status: announcementStatusSchema.default('draft'),

  // Pinned announcements sit at the top of the investor feed.
  isPinned: z.boolean().default(false),

  // Optional attachment (nullable column) — null clears it on update.
  attachmentUrl: fileUrlSchema.nullish(),

  // Nullable `@db.Timestamp` columns. A future publishedAt schedules the post;
  // expiresAt null means the announcement never expires.
  publishedAt: dateSchema.nullish(),
  expiresAt: dateSchema.nullish(),
});

// Cross-field rule shared by create and update: an expiry must come after the
// publish time. Only checked when both values are present — on a partial update
// an absent field means "unchanged".
const addExpiryOrderIssues = (
  data: {
    publishedAt?: Date | null;
    expiresAt?: Date | null;
  },
  ctx: z.RefinementCtx,
) => {
  if (
    data.publishedAt != null &&
    data.expiresAt != null &&
    data.expiresAt <= data.publishedAt
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'expiresAt must be after publishedAt',
      path: ['expiresAt'],
    });
  }
};

// ============================================================================
// Announcement Create Schema
// For POST /admin/announcement
// ============================================================================

export const announcementCreateInputSchema = announcementBaseSchema.superRefine(
  (data, ctx) => {
    addExpiryOrderIssues(data, ctx);
  },
);

export type AnnouncementCreateInput = z.infer<
  typeof announcementCreateInputSchema
>;

// ============================================================================
// Announcement Update Schema
// For PATCH /admin/announcement/:id
// ============================================================================
// All fields optional. `createdById` / `updatedById` are never accepted here —
// the service stamps them from the authenticated admin.
// ============================================================================

export const announcementUpdateInputSchema = announcementBaseSchema
  .partial()
  .superRefine((data, ctx) => {
    addExpiryOrderIssues(data, ctx);
  });

export type AnnouncementUpdateInput = z.infer<
  typeof announcementUpdateInputSchema
>;

// ============================================================================
// Announcement Query Schema
// For GET /admin/announcement
// ============================================================================

export const announcementSortBySchema = z.enum([
  'title',
  'status',
  'priority',
  'isPinned',
  'publishedAt',
  'expiresAt',
  'createdAt',
  'updatedAt',
]);

export const announcementQuerySchema = z
  .object({
    // Free-text search over title and body.
    search: searchValidationSchema,

    // --- Filters ---
    status: announcementStatusSchema.optional(),
    priority: announcementPrioritySchema.optional(),
    // "true"/"false" query string mapped to a real boolean.
    isPinned: queryBooleanSchema.optional(),

    // --- Pagination ---
    page: pageValidationSchema,
    limit: limitValidationSchema,

    // --- Sorting ---
    sortBy: announcementSortBySchema.default('createdAt'),
    sortOrder: sortOrderSchema,
  })

export type AnnouncementQuery = z.infer<typeof announcementQuerySchema>;
