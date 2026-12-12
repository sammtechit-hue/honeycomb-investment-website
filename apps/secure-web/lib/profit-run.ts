import { getActiveBusinessSettings, type AdminInvestment, type AdminMonthlyRate } from './admin';
import { ADMIN_NOTIFICATION_PATH } from './notifications';
import { getEvery, getPage } from './server-api';

// The monthly profit run (POST /admin/monthly-profit-ledger): one ledger row
// of profit per active investment per cycle. Payout items are made from
// those rows, so nothing can be paid until the run has happened.
//
// Nothing runs it automatically. Whatever day it's pressed, the API books
// the cycle that ends the day before this month's cycle day (Bangladesh
// date). So a run from the cycle day to the month's end books the cycle
// that just finished (a second run skips rows already there), while a run
// before the cycle day would book a cycle that hasn't ended yet: the page
// only offers the button from the cycle day on. This module works out that
// cycle and checks, ahead of time, which investments the run will skip.
// The rules mirror createMonthlyLedger in
// apps/api/src/admin/monthly-profit-ledger/monthly-profit-ledger.service.ts.

// A calendar date as UTC midnight, the way the API handles dates.
type Day = Date;

const ymd = (d: Day) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, day: number): Day => new Date(Date.UTC(y, m, day));
const addDays = (d: Day, n: number): Day => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
// Same as the API's addMonths: the day is clamped to the target month's end.
const addMonths = (d: Day, n: number): Day => {
  const lastDay = utc(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0).getUTCDate();
  return utc(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), lastDay));
};

export function dhakaToday(now = new Date()): Day {
  return new Date(`${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })}T00:00:00Z`);
}

export type RunCycle = {
  // The day the run happens (and must be pressed).
  runDate: string;
  cycleStart: string;
  cycleEnd: string;
  // First day of the month whose variable rates the run uses.
  rateMonth: string;
};

// The cycle a run on `runDate` covers. cycleEnd is the day before the run;
// the standard cycle starts on the cycle day of the month before cycleEnd's.
export function cycleFor(runDate: Day, cycleDay: number): RunCycle {
  const cycleEnd = addDays(runDate, -1);
  const cycleStart = utc(cycleEnd.getUTCFullYear(), cycleEnd.getUTCMonth() - 1, cycleDay);
  const rateMonth = utc(runDate.getUTCFullYear(), runDate.getUTCMonth() - 1, 1);
  return { runDate: ymd(runDate), cycleStart: ymd(cycleStart), cycleEnd: ymd(cycleEnd), rateMonth: ymd(rateMonth) };
}

// The API always works from this month's cycle day.
export function thisMonthsRunDate(today: Day, cycleDay: number): Day {
  return utc(today.getUTCFullYear(), today.getUTCMonth(), cycleDay);
}

export type SkipReason =
  | 'no_date'
  | 'not_counting_yet'
  | 'no_term'
  | 'term_finished'
  | 'no_rate'
  | 'fixed_no_rate';

export type InvestmentCheck = {
  investment: AdminInvestment;
  // null: gets a ledger row this run.
  skip: SkipReason | null;
  // A fixed rate of 0% still gets a row, with no profit.
  zeroRate: boolean;
};

// What the run will do with each active investment.
export function checkInvestments(
  investments: AdminInvestment[],
  rates: AdminMonthlyRate[],
  cycle: RunCycle,
  countingDelayDays: number,
): InvestmentCheck[] {
  const cycleEnd = new Date(`${cycle.cycleEnd}T00:00:00Z`).getTime();
  const cycleStart = new Date(`${cycle.cycleStart}T00:00:00Z`).getTime();
  const rated = new Set(
    rates.filter((r) => r.isActive && r.periodMonth.slice(0, 10) === cycle.rateMonth).map((r) => r.projectId),
  );
  return investments.map((investment) => {
    const check = (skip: SkipReason | null, zeroRate = false) => ({ investment, skip, zeroRate });
    if (!investment.investmentDate) return check('no_date');
    const invested = new Date(`${investment.investmentDate.slice(0, 10)}T00:00:00Z`);
    const countingStart = addDays(invested, countingDelayDays);
    if (countingStart.getTime() > cycleEnd) return check('not_counting_yet');
    if (!investment.investmentPeriodMonths) return check('no_term');
    // The term's last counting day; a term that ended before this cycle gets no row.
    const termEnd = addDays(addMonths(countingStart, investment.investmentPeriodMonths), -1);
    if (termEnd.getTime() < cycleStart) return check('term_finished');
    if (investment.investmentType !== 'fixed') return check(rated.has(investment.projectId) ? null : 'no_rate');
    if (investment.rate == null) return check('fixed_no_rate');
    return check(null, Number(investment.rate) === 0);
  });
}

export type RunNotification = { id: string; type: string; message: string; createdAt: string; clickLink: string | null };

export type ProfitRunPlan =
  | { configured: false }
  | {
      configured: true;
      cycleDay: number;
      countingDelayDays: number;
      today: string;
      isRunDay: boolean;
      cycle: RunCycle;
      checks: InvestmentCheck[];
      // The investment list was read in full (it stops at 5,000).
      complete: boolean;
      // A run for this cycle is already on record (from its notification).
      alreadyRun: boolean;
      recentRuns: RunNotification[];
    };

export async function getProfitRunPlan(returnTo: string): Promise<ProfitRunPlan> {
  const settings = await getActiveBusinessSettings(returnTo);
  // The API refuses to run without a cycle day.
  if (!settings?.setcycleday) return { configured: false };
  const cycleDay = settings.setcycleday;
  // The API falls back to 10 days when the column is empty.
  const countingDelayDays = settings.countingStartAfterDays ?? 10;

  const today = dhakaToday();
  const runDate = thisMonthsRunDate(today, cycleDay);
  const cycle = cycleFor(runDate, cycleDay);

  const [investments, rates, notifications] = await Promise.all([
    getEvery<AdminInvestment>('/admin/investment', { status: 'active', sortBy: 'createdAt', sortOrder: 'asc' }, returnTo),
    getEvery<AdminMonthlyRate>('/admin/monthly-rate-setting', { sortBy: 'periodMonth', sortOrder: 'desc' }, returnTo),
    getPage<RunNotification>(
      ADMIN_NOTIFICATION_PATH,
      new URLSearchParams({ type: 'monthly_profit_cycle', limit: '6', sortBy: 'createdAt', sortOrder: 'desc' }),
      returnTo,
    ),
  ]);
  const runs = notifications.data;

  return {
    configured: true,
    cycleDay,
    countingDelayDays,
    today: ymd(today),
    // From the cycle day on, the cycle the API books has ended.
    isRunDay: today.getTime() >= runDate.getTime(),
    cycle,
    checks: checkInvestments(investments.rows, rates.rows, cycle, countingDelayDays),
    complete: investments.complete && rates.complete,
    // The run's notifications say "cycle ending YYYY-MM-DD".
    alreadyRun: runs.some((n) => n.message.includes(`cycle ending ${cycle.cycleEnd}`)),
    recentRuns: runs,
  };
}
