import { z } from "zod";
import {
  limitValidationSchema,
  pageValidationSchema,
  queryBooleanSchema,
  searchValidationSchema,
  sortOrderSchema,
  uuidSchema,
} from "./common.js";
import { investorNotificationTypeSchema } from "./investorNotification.js";

// How many investors one request may target. Keeps the payload bounded; a
// larger audience belongs to an announcement rather than a per-investor row.
const DEFAULT_ADMIN_NOTIFICATION_MAX_RECIPIENTS = 100;
const ADMIN_NOTIFICATION_MAX_RECIPIENTS_ENV_KEY =
  "ADMIN_NOTIFICATION_MAX_RECIPIENTS";

const readEnvVar = (key: string): string | undefined => {
  const env = (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env;
  return env?.[key];
};

const resolveAdminNotificationMaxRecipients = (): number => {
  const raw = readEnvVar(ADMIN_NOTIFICATION_MAX_RECIPIENTS_ENV_KEY)?.trim();
  if (!raw) return DEFAULT_ADMIN_NOTIFICATION_MAX_RECIPIENTS;

  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_ADMIN_NOTIFICATION_MAX_RECIPIENTS;
};

export const ADMIN_NOTIFICATION_MAX_RECIPIENTS =
  resolveAdminNotificationMaxRecipients();

// `title` is required on the model; the bound keeps list rows readable.
const notificationTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(150, "Title cannot exceed 150 characters");

// `message` is optional and stored as VarChar(500) in Prisma.
const notificationMessageSchema = z
  .string()
  .trim()
  .min(1, "Message cannot be empty")
  .max(500, "Message cannot exceed 500 characters")
  .optional();

// In-app target. Either an absolute URL or an in-app route — the same shapes
// the existing notification writers store (`/dashboard/investments/:id`).
const notificationClickLinkSchema = z
  .string()
  .trim()
  .max(500, "Click link cannot exceed 500 characters")
  .refine(
    (value) =>
      value.startsWith("/") || z.string().url().safeParse(value).success,
    "Click link must be an absolute URL or a path starting with /",
  )
  .optional();

// ============================================================================
// Send Notification Input Schema
// For POST /admin/investor-notification
// ============================================================================
// One notification row is written per selected investor, all under the fixed
// `investor_selected_notification` type so they can be told apart from the
// system-generated types in the investor's feed.
// ============================================================================

// Shared by the targeted and the broadcast send, so both routes validate the
// notification content the same way.
const adminNotificationContentShape = {
  title: notificationTitleSchema,
  message: notificationMessageSchema,
  clickLink: notificationClickLinkSchema,
};

export const adminSendInvestorNotificationInputSchema = z
  .object({
    investorIds: z
      .array(uuidSchema)
      .min(1, "Select at least one investor")
      .max(
        ADMIN_NOTIFICATION_MAX_RECIPIENTS,
        `A single notification cannot target more than ${ADMIN_NOTIFICATION_MAX_RECIPIENTS} investors`,
      ),

    ...adminNotificationContentShape,
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();

    data.investorIds.forEach((investorId, index) => {
      if (seen.has(investorId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["investorIds", index],
          message: "Duplicate investorId",
        });
        return;
      }

      seen.add(investorId);
    });
  });

export type AdminSendInvestorNotificationInput = z.infer<
  typeof adminSendInvestorNotificationInputSchema
>;

// ============================================================================
// Send Notification To All Investors Input Schema
// For POST /admin/investor-notification/all
// ============================================================================
// Same content as the targeted send, but the audience is every investor on the
// platform, so there is no recipient list to validate.
// ============================================================================

export const adminSendAllInvestorNotificationInputSchema = z.object(
  adminNotificationContentShape,
);

export type AdminSendAllInvestorNotificationInput = z.infer<
  typeof adminSendAllInvestorNotificationInputSchema
>;

// ============================================================================
// Admin Notification List Query Schema
// For GET /admin/investor-notification
// ============================================================================
// Lists the notifications that were sent to investors. `investorId` narrows the
// list to one investor's feed; every row carries the recipient so the admin can
// tell the recipients apart.
// ============================================================================

export const adminInvestorNotificationSortBySchema = z.enum([
  "createdAt",
  "type",
  "isRead",
  "title",
]);

export const adminInvestorNotificationQuerySchema = z.object({
  // Free-text search over title and message.
  search: searchValidationSchema,

  // --- Filters ---
  type: investorNotificationTypeSchema.optional(),
  // "true"/"false" query string mapped to a real boolean.
  isRead: queryBooleanSchema.optional(),
  investorId: uuidSchema.optional(),

  // --- Pagination ---
  page: pageValidationSchema,
  limit: limitValidationSchema,

  // --- Sorting ---
  sortBy: adminInvestorNotificationSortBySchema.default("createdAt"),
  sortOrder: sortOrderSchema,
});

export type AdminInvestorNotificationQuery = z.infer<
  typeof adminInvestorNotificationQuerySchema
>;
