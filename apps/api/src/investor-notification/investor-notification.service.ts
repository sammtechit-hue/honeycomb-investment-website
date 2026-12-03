import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { InvestorNotificationQuery } from '@investment-platform/contracts/investorNotification';
import { InvestorNotificationType, Prisma } from '@investment-platform/db';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.interface';
import { PrismaService } from '../prisma/prisma.service';
import { fetchData } from '../utils/common/fetchData.util';
import {
  addDays,
  fmt,
  getDhakaDateOnly,
  toDateOnly,
} from '../utils/common/bangladeshTime.util';

const DEFAULT_RENEWAL_REMINDER_DAYS = [15, 7, 3];
const MAX_REMINDER_DAY = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// The admin-controlled array may contain stale or duplicate values; keep the
// run deterministic (highest threshold first).
function normalizeReminderDays(days: number[] | null | undefined): number[] {
  const unique = new Set(
    (days ?? []).filter(
      (day) => Number.isInteger(day) && day >= 1 && day <= MAX_REMINDER_DAY,
    ),
  );

  return unique.size
    ? [...unique].sort((a, b) => b - a)
    : DEFAULT_RENEWAL_REMINDER_DAYS;
}

// Key of the renewal reminder copy inside `BusinessSettings.notificationTemplates`.
const RENEWAL_TEMPLATE_KEY = 'investment_renewal';

const reminderTitle = (daysLeft: number) =>
  `Investment renewal in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;

const reminderMessage = (endDate: Date, daysLeft: number) =>
  `Your investment agreement ends on ${fmt(endDate)} — ` +
  `${daysLeft} day${daysLeft === 1 ? '' : 's'} left. ` +
  'Please review your renewal options.';

interface NotificationTemplate {
  title?: string;
  message?: string;
}

// `notificationTemplates` is admin-editable JSON, so read it defensively: only a
// template object with at least one non-empty string is usable.
function pickTemplate(
  templates: Prisma.JsonValue | null | undefined,
  key: string,
): NotificationTemplate | null {
  if (!templates || typeof templates !== 'object' || Array.isArray(templates)) {
    return null;
  }

  const entry = (templates as Record<string, unknown>)[key];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return null;
  }

  const { title, message } = entry as Record<string, unknown>;
  const template: NotificationTemplate = {
    title: typeof title === 'string' && title.trim() ? title.trim() : undefined,
    message:
      typeof message === 'string' && message.trim() ? message.trim() : undefined,
  };

  return template.title || template.message ? template : null;
}

// Fills `{placeholder}` tokens; unknown tokens are left as written.
function fillTemplate(
  text: string,
  vars: Record<string, string>,
): string {
  return text.replace(/\{(\w+)\}/g, (token, key: string) =>
    key in vars ? vars[key] : token,
  );
}

// Each reminder is identified by the date it belongs to on the schedule
// (agreement end date minus the threshold). The notification's createdAt is set
// to that date, so re-runs — including late catch-up runs — can recognise an
// already-sent reminder without reading title or message. A renewed investment
// with a new end date naturally gets new scheduled dates.
const reminderKey = (investmentId: string, scheduledFor: Date): string =>
  `${investmentId}_${toDateOnly(scheduledFor).getTime()}`;

type RenewalReminderAction =
  | 'created'
  | 'reminder_off'
  | 'skipped_not_in_days'
  | 'skipped_already_sent'
  | 'failed';

interface RenewalReminderDetail {
  investmentId: string;
  investorId: string;
  daysLeft: number;
  action: RenewalReminderAction;
}

export interface RenewalReminderSummary {
  today: string;
  reminderDays: number[];
  scanned: number;
  created: number;
  skippedNotInDays: number;
  skippedAlreadySent: number;
  skippedPreferenceOff: number;
  failed: number;
  details: RenewalReminderDetail[];
}

@Injectable()
export class InvestorNotificationService {
  private readonly logger = new Logger(InvestorNotificationService.name);

  constructor(private readonly prisma: PrismaService) { }

  // --------------------------------------------------------
  // --------------- FindAll Investor Notification -----------
  //---------------------------------------------------------
  //  http://localhost:3000/api/investor-notification?search=profit&type=monthly_profit_cycle_generated&isRead=false&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  async findAll(
    user: AuthenticatedUser,
    query: InvestorNotificationQuery,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    // Resolve the investor profile behind this login so the feed is scoped to
    // the caller — another investor's notifications can never be read here.
    const investor = await this.prisma.investor.findUnique({
      where: { userId: user.userId },
      select: { id: true },
    });

    if (!investor) {
      throw new NotFoundException('No investor profile found for the user');
    }

    const { search, type, isRead, page, limit, sortBy, sortOrder } = query;

    const where: Prisma.InvestorNotificationWhereInput = {
      investorId: investor.id,
      ...(type && { type }),
      ...(isRead !== undefined && { isRead }),   //undefined used for store false value.
      ...(search && {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { message: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const orderBy: Prisma.InvestorNotificationOrderByWithRelationInput[] = [
      { [sortBy]: sortOrder },
      // Tie-breaker on id keeps pagination deterministic.
      { id: 'asc' },
    ];

    // Explicit select — only what the investor feed renders.
    const [notifications, total] = await fetchData(
      this.prisma.investorNotification,
      where,
      orderBy,
      page,
      limit,
      {
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          referenceId: true,
          clickLink: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      },
    );

    return {
      message: 'Notifications fetched successfully',
      success: true,
      data: notifications,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ------------------------------------------------------------------
  // --------------- Process Renewal Reminders -------------------------
  // ------------------------------------------------------------------
  async processRenewalReminders(
    opts: { today?: Date } = {},
  ): Promise<RenewalReminderSummary> {
    const today = toDateOnly(opts.today ?? getDhakaDateOnly());


    // Reminder thresholds come from the active settings row, with the schema
    // default as the fallback when no row is active.
    const settings = await this.prisma.businessSettings.findFirst({
      where: { isActive: true },
      select: { renewalReminderDays: true, notificationTemplates: true },
    });

    const reminderDays = normalizeReminderDays(settings?.renewalReminderDays);

    // Admin-edited copy for the renewal reminder; the built-in wording is used
    // when no settings row exists or the template is missing/malformed.
    const renewalTemplate = pickTemplate(
      settings?.notificationTemplates,
      RENEWAL_TEMPLATE_KEY,
    );

    const summary: RenewalReminderSummary = {
      /** Format Date as YYYY-MM-DD for logs/messages. */
      today: fmt(today),
      reminderDays,
      scanned: 0,
      created: 0,
      skippedNotInDays: 0,
      skippedAlreadySent: 0,
      skippedPreferenceOff: 0,
      failed: 0,
      details: [],
    };

    // Candidates: active investments with at least one day left, up to the
    // widest threshold. Every day in that range is a catch-up opportunity for
    // a reminder missed earlier in the schedule.
    const investments = await this.prisma.investment.findMany({
      where: {
        status: 'active',
        agreementEndDate: {
          not: null,
          gt: today,
          lte: addDays(today, Math.max(...reminderDays)),
        },
      },
      select: { id: true, investorId: true, agreementEndDate: true },
    });

    summary.scanned = investments.length;

    if (investments.length === 0) {
      return summary;
    }

    const existingReminders = await this.prisma.investorNotification.findMany({
      where: {
        type: InvestorNotificationType.investment_renewal,
        referenceId: {
          in: investments.map((investment) => investment.id),
        },
      },
      select: {
        referenceId: true,
        createdAt: true,
      },
    });

    
    // [ inve-1, 2026/04/12 ]
    const sentKeys = new Set(
      existingReminders.flatMap((reminder) =>
        reminder.referenceId
          ? [reminderKey(reminder.referenceId, reminder.createdAt)]
          : [],
      ),
    );

    // One query for every preference held by the candidate investors. A
    // missing row means the type is enabled.
    const investorIds = investments.map((i) => i.investorId);
    const preferences =
      await this.prisma.investorNotificationPreference.findMany({
        where: {
          investorId: { in: investorIds },
          type: 'investment_renewal',
        },
        select: { investorId: true, isEnabled: true },
      });

    const preferenceByInvestor = new Map(
      preferences.map((preference) => [
        preference.investorId,
        preference.isEnabled,
      ]),
    );

    for (const investment of investments) {
      const endDate = investment.agreementEndDate;
      if (!endDate) {
        continue;
      }

      const daysLeft = Math.round(
        (endDate.getTime() - today.getTime()) / DAY_MS,
      );

      // daysLeft	reminderDays	reminderDay
      // 15	[15, 7, 3]	15
      // 14	[15, 7, 3]	15
      // 10	[15, 7, 3]	15
      // 7	[15, 7, 3]	7
      // 5	[15, 7, 3]	7
      // 3	[15, 7, 3]	3
      // 2	[15, 7, 3]	3

      // Newest (smallest) threshold that has come due. If an older reminder was
      // missed during an outage, this single notification catches it up.
      const reminderDay = reminderDays
        .filter((days) => days >= daysLeft)
        .sort((a, b) => a - b)[0];

      // console.log(reminderDay)

      if (reminderDay === undefined) {
        summary.skippedNotInDays++;
        continue;
      }

      // Date this threshold belongs to on the schedule. The createdAt marker
      // makes a late run on a later day still match the same reminder.
      // end date = 2026-12-26 
      const scheduledFor = addDays(endDate, -reminderDay);
      // console.log(scheduledFor)
      const key = reminderKey(investment.id, scheduledFor);

      if (sentKeys.has(key)) {
        summary.skippedAlreadySent++;
        summary.details.push({
          investmentId: investment.id,
          investorId: investment.investorId,
          daysLeft,
          action: 'skipped_already_sent',
        });
        continue;
      }

      const enabled =
        preferenceByInvestor.get(investment.investorId) ?? true;

      try {
        if (enabled) {
          const templateVars = {
            daysLeft: String(daysLeft),
            endDate: fmt(endDate),
          };

          await this.prisma.investorNotification.create({
            data: {
              type: 'investment_renewal',
              title: renewalTemplate?.title
                ? fillTemplate(renewalTemplate.title, templateVars)
                : reminderTitle(daysLeft),
              message: renewalTemplate?.message
                ? fillTemplate(renewalTemplate.message, templateVars)
                : reminderMessage(endDate, daysLeft),
              referenceId: investment.id,
              clickLink: `/dashboard/investments/${investment.id}`,
              investorId: investment.investorId,
              // Backdated to the threshold date — this is the sent marker.
              createdAt: scheduledFor,
            },
          });

          summary.created++;
          sentKeys.add(key);
        } else {
          summary.skippedPreferenceOff++;
        }
        summary.details.push({
          investmentId: investment.id,
          investorId: investment.investorId,
          daysLeft,
          action: enabled ? 'created' : 'reminder_off',
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          summary.skippedAlreadySent++;
          summary.details.push({
            investmentId: investment.id,
            investorId: investment.investorId,
            daysLeft,
            action: 'skipped_already_sent',
          });
          continue;
        }

        // One bad investment must not abort the remaining ones.
        summary.failed++;
        summary.details.push({
          investmentId: investment.id,
          investorId: investment.investorId,
          daysLeft,
          action: 'failed',
        });
        this.logger.error(
          `Renewal reminder failed for investment ${investment.id}: ${error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return summary;
  }
}
