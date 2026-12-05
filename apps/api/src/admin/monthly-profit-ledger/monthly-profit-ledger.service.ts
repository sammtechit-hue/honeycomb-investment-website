
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
    MonthlyProfitLedgerQuery,
} from '@investment-platform/contracts/monthlyProfitLedger';
import { PrismaService } from '../../prisma/prisma.service';
import type { Env } from '../../config/env';

import {
    InvestmentType,
    Prisma,
    AdminNotificationType,
    InvestorNotificationType,
} from '@investment-platform/db';
import { buildOrderBy } from '../../utils/common/build-order-by.util';
import { fetchData } from '../../utils/common/fetchData.util';
import { buildMonthlyProfitLedgerWhere } from '../../utils/common/monthly-profit-ledgerWhereQuery.util';
import {
    fillTemplate,
    pickTemplate,
} from '../../utils/common/notification-template.util';
import { addDays, addMonths, fmt, getDhakaDateOnly, toDateOnly, toOrd } from '../../utils/common/bangladeshTime.util';


const ROUND_HALF_UP = 4; //তৃতীয় ঘরের সংখ্যা ৫ বা তার বেশি হলে দ্বিতীয় ঘর বাড়াবে।

// Key of the monthly profit copy inside `BusinessSettings.notificationTemplates`.
const PROFIT_TEMPLATE_KEY = 'monthly_profit_cycle';

// Fields returned by both admin monthly-profit-ledger endpoints (list + detail),
// so the two views can never drift apart.
const MONTHLY_PROFIT_LEDGER_ADMIN_SELECT = {
    id: true,
    cycleStart: true,
    cycleEnd: true,
    daysCounted: true,
    rateApplied: true,
    profitAmount: true,
    payoutStatus: true,
    principalAmount: true,
    investmentId: true,
    disbursementItemId: true,
    createdAt: true,
    // The investment (and its investor / project) the profit accrued on.
    investment: {
        select: {
            id: true,
            initialAmount: true,
            currentAmount: true,
            status: true,
            investmentDate: true,
            investorId: true,
            investor: {
                select: {
                    fullname: true,
                    user: { select: { email: true, phone: true } },
                },
            },
            project: { select: { id: true, name: true } },
        },
    },
    // The disbursement item that paid this profit out, if any.
    disbursementItem: {
        select: {
            id: true,
            reason: true,
            amount: true,
            isDisbursed: true,
            batchId: true,
        },
    },
} satisfies Prisma.MonthlyProfitLedgerSelect;

function computeProfit(
    amount: Prisma.Decimal,
    ratePercent: Prisma.Decimal,
    days: number,
): Prisma.Decimal {
    return amount
        .mul(ratePercent)
        .div(100)
        .mul(days)
        .div(30)
        .toDecimalPlaces(2, ROUND_HALF_UP);
}

@Injectable()
export class MonthlyProfitLedgerService {
    private readonly logger = new Logger(MonthlyProfitLedgerService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService<Env, true>,
    ) { }

    private result(
        created: number,
        skipped: number,
        cycleEnd: Date,
    ) {
        return {
            message:
                `Profit cycle ending ${fmt(cycleEnd)}: ` +
                `${created} created, ${skipped} skipped`,
            success: true,
            data: { created, skipped },
        };
    }

    private readonly sortColumns = {
        periodMonth: 'cycleEnd',
        rateApplied: 'rateApplied',
        profitAmount: 'profitAmount',
        payoutStatus: 'payoutStatus',
    } as const satisfies Record<
        MonthlyProfitLedgerQuery['sortBy'],
        keyof Prisma.MonthlyProfitLedgerOrderByWithRelationInput
    >;


    //-----------------------------------------------------------------
    // For Getting All MonthlyProfitLedger's Data (admin, every investor)
    //-----------------------------------------------------------------
    // Example: GET /api/admin/monthly-profit-ledger?search=&investmentId=
    //   &investorId=&payoutStatus=accrued&min=&max=&periodFrom=&periodTo=
    //   &page=1&limit=10&sortBy=periodMonth&sortOrder=desc
    async findAllMonthlyLedger(query: MonthlyProfitLedgerQuery) {
        const {
            search,
            investmentId,
            investorId,
            payoutStatus,
            min,
            max,
            periodFrom,
            periodTo,
            page,
            limit,
            sortBy,
            sortOrder,
        } = query;

        const where = buildMonthlyProfitLedgerWhere({
            investorId,
            investmentId,
            search,
            payoutStatus,
            min,
            max,
            periodFrom,
            periodTo,
        });

        // Reuse the Order function
        const orderBy =
            buildOrderBy<Prisma.MonthlyProfitLedgerOrderByWithRelationInput>(
                this.sortColumns[sortBy],
                sortOrder,
            );

        // Reuse the fetch function — current page and total count in parallel.
        const [ledgers, total] = await fetchData(
            this.prisma.monthlyProfitLedger,
            where,
            orderBy,
            page,
            limit,
            { select: MONTHLY_PROFIT_LEDGER_ADMIN_SELECT },
        );

        return {
            message: 'Monthly profit ledgers fetched successfully',
            success: true,
            data: ledgers,
            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ------------------------------------------------------------
    // ---------------------- FindOneMonthlyLedger ----------------
    //-------------------------------------------------------------
    // GET /api/admin/monthly-profit-ledger/:id
    async findOneMonthlyLedger(id: string) {
        const ledger = await this.prisma.monthlyProfitLedger.findUnique({
            where: { id },
            select: MONTHLY_PROFIT_LEDGER_ADMIN_SELECT,
        });

        if (!ledger) {
            throw new NotFoundException(
                `Monthly profit ledger with id ${id} not found`,
            );
        }

        return {
            message: 'Monthly profit ledger fetched successfully',
            success: true,
            data: ledger,
        };
    }


    //-----------------------------------------------------------------
    // For creating All MonthlyProfitLedger's Data for every Investor
    //-----------------------------------------------------------------
    async createMonthlyLedger() {
        const currentMonth = String(getDhakaDateOnly().getUTCMonth() + 1).padStart(2, '0');
        const currentYear = getDhakaDateOnly().getUTCFullYear();



        // Expected to run on the configured cycle day (Bangladesh date); a mismatch only logs a warning.
        // Fetch setcycleday from the active BusinessSettings row.
        const settings = await this.prisma.businessSettings.findFirst({
            where: { isActive: true },
            select: {
                setcycleday: true,
                countingStartAfterDays: true,
                notificationTemplates: true,
            },
        });

        if (!settings?.setcycleday) {
            throw new NotFoundException(
                'No active BusinessSettings row found — cycle day is not configured',
            );
        }

        // Admin-edited copy for the profit notification; the built-in wording
        // below is used when the template is missing or malformed.
        const profitTemplate = pickTemplate(
            settings.notificationTemplates,
            PROFIT_TEMPLATE_KEY,
        );

        const setcycleday = settings.setcycleday ??
            this.config.get('CYCLE_DAY', { infer: true }) ?? 11;
        // console.log(setcycleday)

        // const today = new Date(`${currentYear}-${currentMonth}-${setcycleday}T00:00:00.000Z`);
        // const today = new Date('2026-10-11T00:00:00.000Z')
        // const today = new Date('2026-11-11T20:30:00Z')
        // const today = new Date('2026-12-11T20:30:00Z')
        const today = new Date('2027-01-11T20:30:00Z')


        // console.log(today)
        if (today.getUTCDate() !== setcycleday) {
            this.logger.warn(
                `Profit cycle job should run on the ${setcycleday}th (got ${today.getUTCDate()}th) — continuing anyway`,
            );
        }

        // Example: October 11
        // cycleStart = September 11
        // cycleEnd   = October 10
        const cycleEnd = addDays(today, -1);

        // Standard cycle starts on the 11th of the previous month.
        const standardCycleStart = new Date(
            Date.UTC(
                cycleEnd.getUTCFullYear(),
                cycleEnd.getUTCMonth() - 1,
                setcycleday,
            ),
        );

        // Fetch all active investments.
        const investments = await this.prisma.investment.findMany({
            where: { status: 'active' },
            select: {
                id: true,
                currentAmount: true,
                investmentType: true,
                investmentDate: true,
                investmentPeriodMonths: true,
                rate: true,
                projectId: true,
                investor: { select: { fullname: true } },   // <-- new
            },
        });

        if (investments.length === 0) {
            return this.result(0, 0, cycleEnd);
        }

        // Previous month.
        const previousMonth = new Date(
            Date.UTC(
                today.getUTCFullYear(),
                today.getUTCMonth() - 1,
                1,
            ),
        );

        // Rates are per project now. Load every active rate for the month in
        // one query and key it by project + month so the loop below does no
        // per-investment lookups.
        const monthlyRateRows = await this.prisma.monthlyRateSetting.findMany({
            where: {
                periodMonth: previousMonth,
                isActive: true,
            },
            select: {
                projectId: true,
                periodMonth: true,
                ratePercent: true,
            },
        });


        const rateMonthKey = previousMonth.toISOString().slice(0, 10);
        const rateMonthLabel = previousMonth.toISOString().slice(0, 7);

        const rateByProjectMonth = new Map<string, Prisma.Decimal>();
        for (const row of monthlyRateRows) {
            rateByProjectMonth.set(
                `${row.projectId}:${row.periodMonth.toISOString().slice(0, 10)}`,
                row.ratePercent,
            );
        }

        const candidates: Prisma.MonthlyProfitLedgerCreateManyInput[] = [];
        const projectsMissingRate = new Set<string>();

        let skipped = 0;

        const countingDelayDays =
            settings.countingStartAfterDays ??
            this.config.get('COUNTING_START_AFTER_DAYS', { infer: true }) ?? 10;

        // Investments whose final cycle is the next one.
        const endingSoon: { id: string; investorName: string; endDate: Date }[] = [];
        // Next cycle runs from `today` for one month, e.g. Oct 11 -> Nov 10.
        const nextCycleEnd = addDays(addMonths(today, 1), -1);

        for (const inv of investments) {
            if (!inv.investmentDate) {
                skipped++;
                continue;
            }

            // 2024-03-15T00:00:00.000Z
            const invDate = toDateOnly(inv.investmentDate);

            // Counting starts countingDelayDays after the investment date.
            const countingStart = addDays(invDate, countingDelayDays);
            // console.log(countingStart, "countingStart")

            // Investment is not eligible for this cycle yet.
            if (countingStart.getTime() > cycleEnd.getTime()) {
                skipped++;
                continue;
            }

            // default 3 month
            if (!inv.investmentPeriodMonths) {
                skipped++;
                continue;
            }


            // NEW: investment's last counting day.
            // countingStart 15 Sep + 3 months = 15 Dec, minus 1 day = 14 Dec.
            const investmentEnd = addDays(
                addMonths(countingStart, inv.investmentPeriodMonths),
                -1,
            );

            // NEW: period already finished before this cycle began.
            if (investmentEnd.getTime() < standardCycleStart.getTime()) {
                skipped++;
                continue;
            }

            // Final cycle is the next one -> warn the admins one cycle ahead.
            if (
                investmentEnd.getTime() > cycleEnd.getTime() &&
                investmentEnd.getTime() <= nextCycleEnd.getTime()
            ) {
                endingSoon.push({
                    id: inv.id,
                    investorName: inv.investor.fullname,
                    endDate: investmentEnd,
                });
            }

            // NEW: last cycle is clamped to the investment end date.
            const effectiveCycleEnd =
                investmentEnd.getTime() < cycleEnd.getTime() ? investmentEnd : cycleEnd;

            // Determine whether this is the investment's first cycle.
            const isFirstCycle =
                countingStart.getTime() > standardCycleStart.getTime();


            // First cycle starts from countingStart.
            // Subsequent cycles start from standardCycleStart.
            const actualCycleStart = isFirstCycle
                ? countingStart
                : standardCycleStart;

            // 30-day convention for every cycle (26, 30, 30, 4 ...)
            let daysCounted =
                toOrd(effectiveCycleEnd) - toOrd(actualCycleStart) + 1;
            // console.log(daysCounted);

            if (daysCounted <= 0) {
                skipped++;
                continue;
            }

            let ratePercent = inv.rate;

            if (inv.investmentType !== InvestmentType.fixed) {
                ratePercent =
                    rateByProjectMonth.get(
                        `${inv.projectId}:${rateMonthKey}`,
                    ) ?? null;

                if (ratePercent === null) {
                    // Never accrue 0 — leave the investment out of this run
                    // and surface the missing rate to the admins below.
                    projectsMissingRate.add(inv.projectId);
                    skipped++;
                    continue;
                }
            }

            if (ratePercent === null) {
                skipped++;
                continue;
            }

            // Profit accrues only on principal that is still invested.
            let profitAmount = computeProfit(
                inv.currentAmount,
                ratePercent,
                daysCounted,
            );

            // NEW: if cycle end is investment End date and daycount is less than 10, that investment cycle profit amount will be zero.
            if ((investmentEnd.getTime() < cycleEnd.getTime()) && (daysCounted < 10)) {
                profitAmount = new Prisma.Decimal(0);
                daysCounted = 0;
            }

            candidates.push({
                investmentId: inv.id,
                principalAmount: inv.currentAmount,
                cycleStart: actualCycleStart,
                cycleEnd: effectiveCycleEnd,
                profitAmount,
                daysCounted,
                rateApplied: ratePercent,
                isFinalCycle: investmentEnd.getTime() <= cycleEnd.getTime(), // <-- new
            });
        }

        let missingRateProjectNames: string[] = [];

        if (projectsMissingRate.size > 0) {
            const missingProjects = await this.prisma.project.findMany({
                where: { id: { in: [...projectsMissingRate] } },
                select: { name: true },
            });

            missingRateProjectNames = missingProjects.map(
                (project) => project.name,
            );
            this.logger.warn(
                `No active monthly rate for ${rateMonthLabel} — skipped investments for project(s): ${missingRateProjectNames.join(', ') || [...projectsMissingRate].join(', ')}`,
            );
        }

        // Create all ledger rows together. Notifications go in the same
        // transaction so a run leaves either all of its bookkeeping or none.
        let created = 0;


        if (
            candidates.length > 0 ||
            projectsMissingRate.size > 0 ||
            endingSoon.length > 0
        ) {
            created = await this.prisma.$transaction(async (tx) => {
                let count = 0;

                // ====================================================================
                // CREATE MONTHLY PROFIT LEDGER ENTRIES AND NOTIFY ADMINS
                // If there are eligible investment records, create their monthly
                // profit ledger entries in bulk.
                // skipDuplicates prevents duplicate ledger entries during re-runs.
                // After creation, send one summary notification to admins containing
                // the number of successfully created entries and skipped records.
                // ====================================================================
                if (candidates.length > 0) {
                    const result = await tx.monthlyProfitLedger.createMany({
                        data: candidates,
                        skipDuplicates: true,
                    });
                    count = result.count;

                    // A run has no single row id to reference, so the
                    // notification summarizes the whole batch.
                    await tx.adminNotification.create({
                        data: {
                            type: 'monthly_profit_cycle' as AdminNotificationType,
                            message: `Profit accrual run completed for cycle ending ${fmt(cycleEnd)}: ${result.count} ledger entries created, ${skipped} skipped.`,
                            isRead: false,
                            clickLink: '/admin/monthly-profit-ledger',
                        },
                    });

                    // ================================================================
                    // NOTIFY INVESTORS ABOUT THE PROFIT THEY EARNED
                    // createMany returns no ids, so re-read the rows for the cycles
                    // just processed (one row per investmentId + cycleStart).
                    // Only positive profit gets a notification — a final cycle
                    // clamped to zero days must not send "profit 0.00" — and the
                    // database applies that filter instead of the app.
                    // ================================================================
                    const cycleLedgers = await tx.monthlyProfitLedger.findMany({
                        where: {
                            profitAmount: { gt: 0 },
                            OR: candidates.map((candidate) => ({
                                investmentId: candidate.investmentId,
                                cycleStart: candidate.cycleStart as Date,
                            })),
                            // [
                            //   { investmentId: 101, cycleStart: "2024-01-01" }, // string at runtime, typed as Date
                            //   { investmentId: 102, cycleStart: "2024-02-15" },
                            //   { investmentId: 103, cycleStart: "2024-03-10" },
                            // ]
                        },
                        select: {
                            id: true,
                            cycleStart: true,
                            cycleEnd: true,
                            profitAmount: true,
                            investmentId: true,
                            investment: {
                                select: {
                                    investorId: true,
                                    project: { select: { name: true } },
                                },
                            },
                        },
                    });

                    if (cycleLedgers.length > 0) {
                        // A missing preference row means the type is enabled.
                        const preferences =
                            await tx.investorNotificationPreference.findMany({
                                where: {
                                    investorId: {
                                        in: cycleLedgers.map(
                                            (ledger) => ledger.investment.investorId,
                                        ),
                                    },
                                    type: 'monthly_profit_cycle_generated',
                                },
                                select: { investorId: true, isEnabled: true },
                            });

                        const preferenceByInvestor = new Map(
                            preferences.map((preference) => [
                                preference.investorId,
                                preference.isEnabled,
                            ]),
                        );

                        const investorNotifications = cycleLedgers
                            .filter(
                                (ledger) =>
                                    preferenceByInvestor.get(
                                        ledger.investment.investorId,
                                    ) ?? true,
                            )
                            .map((ledger) => {
                                const projectName =
                                    ledger.investment.project?.name ?? '';
                                const profitAmount =
                                    ledger.profitAmount.toFixed(2);
                                const templateVars = {
                                    profitAmount: `${profitAmount} BDT`,
                                    projectName,
                                    cycleStart: fmt(ledger.cycleStart),
                                    cycleEnd: fmt(ledger.cycleEnd),
                                };

                                return {
                                    type: 'monthly_profit_cycle_generated' as InvestorNotificationType,
                                    title: profitTemplate?.title
                                        ? fillTemplate(
                                            profitTemplate.title,
                                            templateVars,
                                        )
                                        : `Profit of ${profitAmount} BDT added`,
                                    message: (
                                        profitTemplate?.message
                                            ? fillTemplate(
                                                profitTemplate.message,
                                                templateVars,
                                            )
                                            : `Your investment${projectName
                                                ? ` in ${projectName}`
                                                : ''
                                            } earned ${profitAmount} BDT profit ` +
                                            `for the cycle ${templateVars.cycleStart} to ${templateVars.cycleEnd}. ` +
                                            'The amount has been added to your monthly profit ledger.'
                                    ).slice(0, 500),
                                    referenceId: ledger.id,
                                    clickLink: '/dashboard/profit',
                                    investorId: ledger.investment.investorId,
                                };
                            });

                        if (investorNotifications.length > 0) {
                            await tx.investorNotification.createMany({
                                data: investorNotifications,
                            });
                        }
                    }
                }

                // ====================================================================
                // NOTIFY ADMINS ABOUT PROJECTS MISSING AN ACTIVE MONTHLY RATE
                // If any projects do not have an active monthly rate for the required
                // rate month, prepare their project names and create an admin
                // notification.
                // This notification helps admins identify projects whose investments
                // could not receive profit ledger entries because of missing rates.
                // ====================================================================
                if (projectsMissingRate.size > 0) {
                    const projectNames =
                        missingRateProjectNames.length > 0
                            ? missingRateProjectNames.join(', ')
                            : [...projectsMissingRate].join(', ');

                    await tx.adminNotification.create({
                        data: {
                            type: 'monthly_profit_cycle' as AdminNotificationType,
                            message: `Profit accrual run for cycle ending ${fmt(cycleEnd)} skipped investments in project(s) with no active monthly rate for ${rateMonthLabel}: ${projectNames}.`,
                            isRead: false,
                            clickLink: '/admin/monthly-rate-setting',
                        },
                    });
                }

                // ====================================================================
                // NOTIFY ADMINS ABOUT INVESTMENTS APPROACHING THEIR END DATE
                // If any investments are approaching their ending date, first check
                // whether an investment-ending notification already exists for them.
                // This prevents duplicate notifications when the same daily job runs
                // multiple times on the same day.
                // Only investments that have not already been notified will receive
                // a new admin notification.
                // ====================================================================
                if (endingSoon.length > 0) {
                    // A same-day re-run must not notify twice for the same investment.
                    const alreadyNotified = await tx.adminNotification.findMany({
                        where: {
                            type: 'investment_ending' as AdminNotificationType,
                            referenceId: { in: endingSoon.map((e) => e.id) },
                        },
                        select: { referenceId: true },
                    });

                    const notifiedIds = new Set(
                        alreadyNotified.map((n) => n.referenceId),
                    );

                    // ================================================================
                    // FILTER OUT INVESTMENTS THAT HAVE ALREADY BEEN NOTIFIED
                    // Keep only investments whose IDs are not present in the existing
                    // notification records, so each investment is notified only once.
                    // ================================================================
                    const toNotify = endingSoon.filter(
                        (e) => !notifiedIds.has(e.id),
                    );

                    // ================================================================
                    // CREATE NOTIFICATIONS FOR INVESTMENTS NOT PREVIOUSLY NOTIFIED
                    // If there are any remaining investments after filtering, create
                    // their notifications in bulk using createMany.
                    // ================================================================
                    if (toNotify.length > 0) {
                        await tx.adminNotification.createMany({
                            data: toNotify.map((e) => ({
                                type: 'investment_ending' as AdminNotificationType,
                                referenceId: e.id,
                                message: `Investment of ${e.investorName} ends on ${fmt(e.endDate)}. The next cycle is its final one.`.slice(0, 500),
                                isRead: false,
                                clickLink: '/admin/investment',
                            })),
                        });
                    }
                }

                // Return the number of newly created monthly profit ledger entries.
                return count;
            });
        }

        return this.result(
            created,
            skipped,
            cycleEnd,
        );
    }

}
