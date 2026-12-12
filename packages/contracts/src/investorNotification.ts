import { z } from 'zod';
import {
  limitValidationSchema,
  pageValidationSchema,
  queryBooleanSchema,
  searchValidationSchema,
  sortOrderSchema,
} from './common.js';

// ============================================================================
// Investor Notification — shared zod contracts
// Source of truth: Prisma model `InvestorNotification` (schema.prisma §24)
// ============================================================================

// Mirrors Prisma `InvestorNotificationType` enum
export const investorNotificationTypeSchema = z.enum([
  'investment_renewal',
  'monthly_profit_cycle_generated',
  'investor_activated',
  'investor_profile_updated',
  'investment_activated',
  'investor_selected_notification',
]);

// ============================================================================
// Investor Notification Query Schema
// For GET /investor-notification
// ============================================================================

export const investorNotificationSortBySchema = z.enum([
  'type',
  'isRead',
  'createdAt',
]);

// Notes, `investorId` is never accepted here — the feed is always scoped to
// the authenticated investor's own record (see investor-notification.service).
export const investorNotificationQuerySchema = z.object({
  // Free-text search over title and message.
  search: searchValidationSchema,

  // --- Filters ---
  type: investorNotificationTypeSchema.optional(),
  // "true"/"false" query string mapped to a real boolean.
  isRead: queryBooleanSchema.optional(),

  // --- Pagination ---
  page: pageValidationSchema,
  limit: limitValidationSchema,

  // --- Sorting ---
  sortBy: investorNotificationSortBySchema.default('createdAt'),
  sortOrder: sortOrderSchema,
});

export type InvestorNotificationQuery = z.infer<
  typeof investorNotificationQuerySchema
>;

// ============================================================================
// Renewal Reminder Run Schema
// For POST /admin/investor-notification/renewal-reminders/run
// ============================================================================

export const runRenewalRemindersInputSchema = z.object({
  // Date-only override (Asia/Dhaka calendar date) for testing a run.
  today: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Today must be a date in YYYY-MM-DD format')
    .optional(),

  // Log what would be created without writing anything.
  dryRun: z.boolean().default(false),
});

export type RunRenewalRemindersInput = z.infer<
  typeof runRenewalRemindersInputSchema
>;



