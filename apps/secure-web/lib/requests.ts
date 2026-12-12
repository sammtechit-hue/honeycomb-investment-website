import type {
  DisbursementPeriod,
  InvestmentStatus,
  InvestorNotificationType,
  RenewalStatus,
  WithdrawalStatus,
} from './investor';
import { getJson, getPage, type Page } from './server-api';

// Server-side reads for the admin withdrawal and renewal screens. Shapes
// mirror WITHDRAWAL_REQUEST_ADMIN_SELECT
// (apps/api/src/admin/withdrawal-request/withdrawal-request.service.ts) and
// ADMIN_RENEWAL_REQUEST_SELECT
// (apps/api/src/admin/investment-renewal-request/investment-renewal-request.service.ts).

export type AdminWithdrawal = {
  id: string;
  requestedAmount: string;
  requestDate: string;
  noticePeriodDays: number;
  noticePeriodEnd: string;
  disbursementDate: string | null;
  overrideReason: string | null;
  // The admin profile's user id that approved it into the notice period.
  reviewedBy: string | null;
  reviewedAt: string | null;
  cancelReason: string | null;
  // Set when it moves to "ready": the notice-period days and principal + ROI.
  finalRoiDays: number | null;
  finalRoiAmount: string | null;
  status: WithdrawalStatus;
  investmentId: string;
  paidDisbursementItemId: string | null;
  createdAt: string;
  updatedAt: string;
  investment: {
    id: string;
    initialAmount: string;
    currentAmount: string;
    withdrawnAmount: string;
    status: InvestmentStatus;
    investmentDate: string | null;
    investorId: string;
    investor: { fullname: string; user: { email: string; phone: string | null } };
    project: { id: string; name: string };
  };
  paidDisbursementItem: {
    id: string;
    reason: string;
    amount: string;
    isDisbursed: boolean;
    batchId: string | null;
  } | null;
};

// What staff can move a request to from each status (the API's
// ADMIN_WITHDRAWAL_TRANSITIONS).
export const WITHDRAWAL_NEXT: Record<WithdrawalStatus, readonly WithdrawalStatus[]> = {
  pending: ['notice_period', 'rejected', 'cancelled'],
  notice_period: ['ready', 'cancelled'],
  ready: ['paid', 'cancelled'],
  paid: [],
  cancelled: [],
  rejected: [],
};

export function listWithdrawals(query: URLSearchParams, returnTo: string): Promise<Page<AdminWithdrawal>> {
  return getPage<AdminWithdrawal>('/admin/withdrawal-request', query, returnTo);
}

export async function getWithdrawal(id: string, returnTo: string): Promise<AdminWithdrawal | null> {
  const res = await getJson<{ data: AdminWithdrawal }>(`/admin/withdrawal-request/${id}`, returnTo);
  return res?.data ?? null;
}

export type AdminRenewal = {
  id: string;
  status: RenewalStatus;
  requestedPeriodMonths: number;
  previousPeriodMonths: number;
  previousAgreementEndDate: string;
  // Shown to the investor.
  rejectionReason: string | null;
  // Staff only.
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  investmentId: string;
  investorId: string;
  investment: {
    status: InvestmentStatus;
    investmentPeriodMonths: number | null;
    disbursementPeriod: DisbursementPeriod;
    agreementEndDate: string | null;
    investor: { id: string; fullname: string };
    project: { id: string; name: string };
  };
};

export function listRenewals(query: URLSearchParams, returnTo: string): Promise<Page<AdminRenewal>> {
  return getPage<AdminRenewal>('/admin/investment-renewal-request', query, returnTo);
}

export async function getRenewal(id: string, returnTo: string): Promise<AdminRenewal | null> {
  const res = await getJson<{ data: AdminRenewal }>(`/admin/investment-renewal-request/${id}`, returnTo);
  return res?.data ?? null;
}

// The reminder run's response (RenewalReminderSummary in
// apps/api/src/investor-notification/investor-notification.service.ts).
export type ReminderRunSummary = {
  today: string;
  reminderDays: number[];
  scanned: number;
  created: number;
  skippedNotInDays: number;
  skippedAlreadySent: number;
  skippedPreferenceOff: number;
  failed: number;
};

// Notifications in investors' feeds, as staff see them
// (GET /admin/investor-notification; findAllAdminInvestorNotification in
// apps/api/src/admin/investor-notification/investor-notification.service.ts).
export type AdminInvestorNotification = {
  id: string;
  type: InvestorNotificationType;
  title: string;
  message: string | null;
  referenceId: string | null;
  clickLink: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  investor: { id: string; fullname: string };
};

export function listInvestorNotifications(
  query: URLSearchParams,
  returnTo: string,
): Promise<Page<AdminInvestorNotification>> {
  return getPage<AdminInvestorNotification>('/admin/investor-notification', query, returnTo);
}
