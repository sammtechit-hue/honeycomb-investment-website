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

// Admin-editable copy for the investor notifications, keyed by notification type
// (e.g. "investment_renewal"). Stored as JSON on `BusinessSettings`; `{name}`
// tokens in the copy are filled in at send time.
const notificationTemplateSchema = z
    .object({
        title: z
            .string()
            .trim()
            .max(200, 'Template title cannot exceed 200 characters')
            .optional(),
        message: z
            .string()
            .trim()
            .max(1000, 'Template message cannot exceed 1000 characters')
            .optional(),
    })
    .refine((template) => template.title || template.message, {
        message: 'A template needs a title or a message',
    });

const notificationTemplatesSchema = z
    .record(
        z
            .string()
            .regex(
                /^[A-Za-z0-9_]+$/,
                'Template keys may only contain letters, numbers and underscores',
            )
            .min(1, 'Template key is required')
            .max(50, 'Template key cannot exceed 50 characters'),
        notificationTemplateSchema,
    )
    .refine((templates) => Object.keys(templates).length <= 50, {
        message: 'At most 50 templates are allowed',
    });

export type NotificationTemplates = z.infer<typeof notificationTemplatesSchema>;

// Default copy written to `notificationTemplates` when a create request omits
// them. The `{placeholder}` tokens are filled in at send time.
export const DEFAULT_NOTIFICATION_TEMPLATES = {
    investment_renewal: {
        title: 'Investment renewal in {daysLeft} days',
        message:
            'Your investment agreement ends on {endDate} — {daysLeft} days left. Please review your renewal options.',
    },
    monthly_profit_cycle: {
        title: 'Monthly profit generated',
        message:
            'Your monthly profit of {profitAmount} has been generated for {projectName}.',
    },
    investment_approved: {
        title: 'Investment approved',
        message: 'Your investment in {projectName} has been approved.',
    },
} satisfies NotificationTemplates;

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

    notificationTemplates: notificationTemplatesSchema.default(
        DEFAULT_NOTIFICATION_TEMPLATES,
    ),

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

    notificationTemplates: notificationTemplatesSchema.optional(),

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