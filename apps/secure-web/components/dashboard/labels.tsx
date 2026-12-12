import { formatRate } from '@/lib/format';
import type {
  DisbursementPeriod,
  Investment,
  InvestmentStatus,
  InvestorNotificationType,
  LedgerRow,
  RenewalStatus,
  WithdrawalStatus,
} from '@/lib/investor';
import { payoutState, type PayoutState } from '@/lib/payout-progress';
import { Badge, type BadgeTone } from './ui';

const INVESTMENT_STATUS: Record<InvestmentStatus, [string, BadgeTone]> = {
  pending: ['Pending review', 'muted'],
  active: ['Active', 'success'],
  rejected: ['Rejected', 'danger'],
  closed: ['Closed', 'outline'],
};

export function InvestmentStatusBadge({ status }: { status: InvestmentStatus }) {
  const [label, tone] = INVESTMENT_STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

const PAYMENT_STATUS = {
  pending: ['Payment pending', 'muted'],
  confirmed: ['Payment confirmed', 'success'],
  overdue: ['Payment overdue', 'danger'],
} as const satisfies Record<NonNullable<Investment['incomingPayments']>['status'], [string, BadgeTone]>;

export function PaymentStatusBadge({ payment }: { payment: Investment['incomingPayments'] }) {
  if (!payment) return <Badge tone="outline">No payment yet</Badge>;
  const [label, tone] = PAYMENT_STATUS[payment.status];
  return <Badge tone={tone}>{label}</Badge>;
}

const PAYOUT_STATE: Record<PayoutState, [string, BadgeTone]> = {
  building: ['Awaiting payout', 'muted'],
  being_paid: ['Being paid', 'outline'],
  paid: ['Paid', 'success'],
};

// Awaiting payout → Being paid (in a payout the team is sending) → Paid
// (the bank has confirmed it).
export function PayoutStatusBadge({ row }: { row: Pick<LedgerRow, 'payoutStatus' | 'disbursementItemId'> }) {
  const [label, tone] = PAYOUT_STATE[payoutState(row)];
  return <Badge tone={tone}>{label}</Badge>;
}

export function PayoutBadge({ paid }: { paid: boolean }) {
  const [label, tone] = PAYOUT_STATE[paid ? 'paid' : 'being_paid'];
  return <Badge tone={tone}>{label}</Badge>;
}

const PERIOD_LABEL: Record<DisbursementPeriod, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-yearly',
  yearly: 'Yearly',
};

export function payoutLabel(period: DisbursementPeriod) {
  return PERIOD_LABEL[period];
}

export function rateLabel(investment: Pick<Investment, 'investmentType' | 'rate'>) {
  if (investment.investmentType === 'unfixed') return 'Islamic profit sharing, set monthly';
  return investment.rate ? `Fixed ${formatRate(investment.rate)} monthly` : 'Fixed monthly rate';
}

// Shared with the admin screens, which use the same steps.
export const WITHDRAWAL_STATUS: Record<WithdrawalStatus, [string, BadgeTone]> = {
  pending: ['Requested', 'solid'],
  notice_period: ['In notice period', 'warning'],
  ready: ['Being paid', 'outline'],
  paid: ['Paid', 'success'],
  cancelled: ['Cancelled', 'outline'],
  rejected: ['Rejected', 'danger'],
};

export function WithdrawalStatusBadge({ status }: { status: WithdrawalStatus }) {
  const [label, tone] = WITHDRAWAL_STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export const RENEWAL_STATUS: Record<RenewalStatus, [string, BadgeTone]> = {
  pending: ['Awaiting review', 'solid'],
  approved: ['Approved', 'success'],
  rejected: ['Not approved', 'danger'],
  cancelled: ['Cancelled', 'outline'],
};

export function RenewalStatusBadge({ status }: { status: RenewalStatus }) {
  const [label, tone] = RENEWAL_STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

// "3 months", "1 month".
export const monthsLabel = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`;

// What each investor notification is about, in the investor's words.
export const INVESTOR_NOTIFICATION_LABEL: Record<InvestorNotificationType, string> = {
  investment_renewal: 'Renewal reminder',
  monthly_profit_cycle_generated: 'Profit added',
  investor_activated: 'Account',
  investor_profile_updated: 'Profile',
  investment_activated: 'Investment activated',
  investor_selected_notification: 'Message from HoneyComb',
};
