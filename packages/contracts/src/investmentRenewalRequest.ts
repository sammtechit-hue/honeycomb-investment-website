import { z } from 'zod';
import {
  limitValidationSchema,
  pageValidationSchema,
  searchValidationSchema,
  sortOrderSchema,
  uuidSchema,
} from './common.js';

// ============================================================================
// Investment Renewal Request — shared zod contracts
// Source of truth: Prisma model `InvestmentRenewalRequest` (schema.prisma §24)
// ============================================================================

// Mirrors Prisma `RenewalRequestStatus` enum
export const renewalRequestStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);

export const requestedPeriodMonthsSchema = z.coerce
  .number()
  .int('Requested period must be a whole number of months')
  .min(1, 'Requested period must be at least 1 month');

// ============================================================================
// Investment Renewal Request Create Schema
// For POST /investment-renewal-request
// ============================================================================

export const investmentRenewalRequestCreateInputSchema = z.object({
  investmentId: uuidSchema,
  requestedPeriodMonths: requestedPeriodMonthsSchema,
});

export type InvestmentRenewalRequestCreateInput = z.infer<
  typeof investmentRenewalRequestCreateInputSchema
>;

// ============================================================================
// Investment Renewal Request Update Schema
// For PATCH /admin/investment-renewal-request/:id
// ============================================================================

export const investmentRenewalRequestUpdateInputSchema = z
  .object({
    // status: renewalRequestStatusSchema.exclude(['pending', 'cancelled']),
    status: renewalRequestStatusSchema.optional(),
    requestedPeriodMonths: requestedPeriodMonthsSchema.optional(),
    rejectionReason: z
      .string()
      .trim()
      .min(5, 'Rejection reason is required (min 5 characters)')
      .max(500, 'Rejection reason cannot exceed 500 characters')
      .optional(),
    adminNote: z
      .string()
      .trim()
      .max(500, 'Admin note cannot exceed 500 characters')
      .optional(),
  })
  .refine((data) => data.status !== 'rejected' || !!data.rejectionReason, {
    message: 'rejectionReason is required when rejecting a renewal request',
    path: ['rejectionReason'],
  });

export type InvestmentRenewalRequestUpdateInput = z.infer<
  typeof investmentRenewalRequestUpdateInputSchema
>;

// ============================================================================
// Investment Renewal Request Query Schema
// For GET /investment-renewal-request and GET /admin/investment-renewal-request
// ============================================================================

export const investmentRenewalRequestSortBySchema = z.enum([
  'status',
  'requestedPeriodMonths',
  'createdAt',
  'reviewedAt',
]);

export const investmentRenewalRequestQuerySchema = z.object({
  search: searchValidationSchema,
  status: renewalRequestStatusSchema.optional(),
  investmentId: uuidSchema.optional(),
  investorId: uuidSchema.optional(),
  page: pageValidationSchema,
  limit: limitValidationSchema,
  sortBy: investmentRenewalRequestSortBySchema.default('createdAt'),
  sortOrder: sortOrderSchema,
});

export type InvestmentRenewalRequestQuery = z.infer<
  typeof investmentRenewalRequestQuerySchema
>;
