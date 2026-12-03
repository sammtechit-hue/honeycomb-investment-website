import { z } from 'zod';
import { investorNotificationTypeSchema } from './investorNotification.js';
import {
  limitValidationSchema,
  pageValidationSchema,
  queryBooleanSchema,
  sortOrderSchema,
} from './common.js';

// ============================================================================
// Investor Notification Preference — shared zod contracts
// Source of truth: Prisma model `InvestorNotificationPreference` (schema.prisma §23)
// ============================================================================

// ============================================================================
// Investor Notification Preference Query Schema
// For GET /investor-notification-preference
// ============================================================================

export const investorNotificationPreferenceSortBySchema = z.enum([
  'type',
  'isEnabled',
  'updatedAt',
]);

// `investorId` is never accepted here — the list is always scoped to the
// authenticated investor's own record (see the preference service).
export const investorNotificationPreferenceQuerySchema = z.object({
  // --- Filters ---
  type: investorNotificationTypeSchema.optional(),
  // "true"/"false" query string mapped to a real boolean.
  isEnabled: queryBooleanSchema.optional(),

  // --- Pagination ---
  page: pageValidationSchema,
  limit: limitValidationSchema,

  // --- Sorting ---
  sortBy: investorNotificationPreferenceSortBySchema.default('type'),
  sortOrder: sortOrderSchema,
});

export type InvestorNotificationPreferenceQuery = z.infer<
  typeof investorNotificationPreferenceQuerySchema
>;
