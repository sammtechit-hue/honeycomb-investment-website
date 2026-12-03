import { z } from 'zod';
import {
    limitValidationSchema,
    pageValidationSchema,
    percentSchema,
    queryBooleanSchema,
    searchValidationSchema,
    sortOrderSchema,
} from './common.js';


const DaySchema = z
    .coerce
    .number()
    .int('Cycle day must be a whole number')
    .min(1, 'Cycle day must be between 1 and 28')
    .max(28, 'Cycle day must be between 1 and 28');


const businessSettingsLabelSchema = z
    .string()
    .trim()
    .max(200, 'Label cannot exceed 200 characters');

// Days before an investment's agreement end date on which the investor gets a
// renewal reminder (e.g. [15, 7, 3]). Stored on `BusinessSettings`.
const renewalReminderDaySchema = z
    .coerce
    .number()
    .int('Reminder day must be a whole number')
    .min(1, 'Reminder day must be at least 1')
    .max(365, 'Reminder day cannot exceed 365');

const renewalReminderDaysSchema = z
    .array(renewalReminderDaySchema)
    .min(1, 'At least one reminder day is required')
    .max(31, 'At most 31 reminder days are allowed')
    .refine((days) => new Set(days).size === days.length, {
        message: 'Reminder days must be unique',
    });

// Create
// -------------------------------------------------------------------------
export const businessSettingsCreateInputSchema = z.object({
    rate: percentSchema.optional(),
    setcycleday: DaySchema.optional(),
    countingStartAfterDays: z
        .coerce
        .number()
        .int('Cycle day must be a whole number')
        .min(0, 'Cycle day must be at least 0').optional(),

    renewalReminderDays: renewalReminderDaysSchema.optional(),

    label: businessSettingsLabelSchema.optional(),
})

export type BusinessSettingsCreateInputSchema = z.infer<typeof businessSettingsCreateInputSchema>;


// Update
// -------------------------------------------------------------------------
export const businessSettingsUpdateInputSchema = z.object({
    rate: percentSchema.optional(),
    setcycleday: DaySchema.optional(),
    countingStartAfterDays: DaySchema.optional(),

    renewalReminderDays: renewalReminderDaysSchema.optional(),

    label: businessSettingsLabelSchema.optional(),
    isActive: z.boolean().optional(),
})

export type BusinessSettingsUpdateInputSchema = z.infer<typeof businessSettingsUpdateInputSchema>

// Query
// -------------------------------------------------------------------------
export const businessSettingsSortBySchema = z.enum([
    'rate',
    'setcycleday',
    'countingStartAfterDays',
    'isActive',
    'createdAt',
]);

export const businessSettingsQuerySchema = z.object({
    page: pageValidationSchema,
    limit: limitValidationSchema,

    sortBy: businessSettingsSortBySchema.default('createdAt'),
    sortOrder: sortOrderSchema,

    isActive: queryBooleanSchema.optional(),
    search: searchValidationSchema,
});

export type BusinessSettingsQuery = z.infer<typeof businessSettingsQuerySchema>;