import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getAll, getJson, getPage, type Page } from './server-api';
import { requireSessionUser, type SessionUser } from './session';

export { withdrawalNoticeDays } from './withdrawal-rules';

// Server-side reads for the investor dashboard. Only endpoints that the
// API scopes to the signed-in investor are used here.

export type InvestorStatus = 'pending' | 'uploaded_kyc' | 'rejected' | 'active' | 'suspended' | 'deactivated';

// Until an admin approves it, the investor only has an application: they see
// it on /verification (and edit it there after a rejection), not the portal.
export const APPLICATION_STATUSES: readonly InvestorStatus[] = ['pending', 'uploaded_kyc', 'rejected'];
export const isApplication = (status: InvestorStatus) => APPLICATION_STATUSES.includes(status);
export type InvestorCategory = 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum' | 'titanium';

export type InvestorProfile = {
  id: string;
  fullname: string;
  address: string | null;
  profession: string | null;
  workplace: string | null;
  // Hidden by the API until verification is complete.
  category?: InvestorCategory;
  status: InvestorStatus;
  totalInvestmentAmount: string;
  approvedAt: string | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  createdAt: string;
  user: { email: string; phone: string | null; lastLoginAt: string | null };
  kycDocuments: {
    nidFront: string;
    nidBack: string;
    photo: string;
    verificationStatus: 'pending' | 'verified' | 'rejected';
    uploadedAt: string;
  } | null;
  bankAccount: {
    id: string;
    selectedBank: 'city_bank' | 'others';
    bankName: string;
    accountName: string;
    accountNumber: string;
    routingNumber: string;
    accountType: 'savings' | 'current' | null;
    branchName: string | null;
    isActive: boolean;
  }[];
  nominee: {
    nomineeName: string;
    nomineePhone: string | null;
    relation: string;
    nomineeNidFront: string | null;
    nomineeNidBack: string | null;
    nomineePhoto: string | null;
  } | null;
};

export type InvestmentStatus = 'pending' | 'active' | 'rejected' | 'closed';
export type DisbursementPeriod = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';

export type Investment = {
  id: string;
  projectId: string;
  project: { name: string };
  // The amount requested (and, once active, invested).
  initialAmount: string;
  // Principal still invested: 0 until activation, lower after a paid
  // withdrawal, 0 again once everything is withdrawn.
  currentAmount: string;
  withdrawnAmount: string;
  rate: string | null;
  investmentType: 'fixed' | 'unfixed';
  investmentPeriodMonths: number | null;
  disbursementPeriod: DisbursementPeriod;
  status: InvestmentStatus;
  investmentDate: string | null;
  agreementEndDate: string | null;
  incomingPayments: {
    amount: string;
    paymentMethod: string;
    status: 'pending' | 'confirmed' | 'overdue';
    confirmedAt: string | null;
  } | null;
};

// The principal an investment is earning on right now: the requested amount
// until it's activated, then what's left after withdrawals.
export function principalOf(i: Pick<Investment, 'status' | 'initialAmount' | 'currentAmount'>) {
  return i.status === 'pending' || i.status === 'rejected' ? i.initialAmount : i.currentAmount;
}

export type LedgerRow = {
  id: string;
  cycleStart: string;
  cycleEnd: string;
  daysCounted: number;
  rateApplied: string;
  profitAmount: string;
  principalAmount: string;
  payoutStatus: 'accrued' | 'disbursed';
  // The investment's last cycle: its payout also returns the principal.
  isFinalCycle: boolean;
  investmentId: string;
  // Set once staff put this month into a payout (see lib/payout-progress).
  disbursementItemId: string | null;
};

// cache() lets the layout and the page share one fetch per request.
export const getProfile = cache((returnTo: string) => getJson<InvestorProfile>('/investor', returnTo));

export const getInvestments = cache((returnTo: string) =>
  getAll<Investment>('/investment', 'sortBy=createdAt&sortOrder=desc', returnTo),
);

export const getLedger = cache((returnTo: string) =>
  getAll<LedgerRow>('/monthly-profit-ledger', 'sortBy=periodMonth&sortOrder=desc', returnTo),
);

export type OpenProject = {
  id: string;
  name: string;
  description: string | null;
  minimumInvestment: string;
  startDate: string;
};

// Projects an investor can put money into right now. The API also rejects
// projects past their end date, which this list doesn't carry; that case
// surfaces as the API's error message on submit.
export const getOpenProjects = cache(async (returnTo: string) => {
  const projects = await getAll<OpenProject>(
    '/project',
    'status=OPEN&isActive=true&isVisible=true&sortBy=name&sortOrder=asc',
    returnTo,
  );
  const now = Date.now();
  return projects.filter((p) => new Date(p.startDate).getTime() <= now);
});

// ---------------------------------------------------------------------------
// Withdrawals (WITHDRAWAL_REQUEST_LIST_SELECT in
// apps/api/src/withdrawal-request/withdrawal-request.service.ts)
// ---------------------------------------------------------------------------

export type WithdrawalStatus = 'pending' | 'notice_period' | 'ready' | 'paid' | 'cancelled' | 'rejected';

// Still being handled: the API allows one of these per investment.
export const OPEN_WITHDRAWAL_STATUSES: readonly WithdrawalStatus[] = ['pending', 'notice_period', 'ready'];

export type Withdrawal = {
  id: string;
  investmentId: string;
  requestedAmount: string;
  requestDate: string;
  noticePeriodDays: number;
  noticePeriodEnd: string;
  disbursementDate: string | null;
  // Written by staff and shown to the investor.
  overrideReason: string | null;
  cancelReason: string | null;
  status: WithdrawalStatus;
  createdAt: string;
  investment: {
    id: string;
    initialAmount: string;
    currentAmount: string;
    withdrawnAmount: string;
    status: InvestmentStatus;
    projectId: string;
    project: { name: string };
  };
};

export const getWithdrawals = cache((returnTo: string) =>
  getAll<Withdrawal>('/withdrawal-request', 'sortBy=requestDate&sortOrder=desc', returnTo),
);

// The investor PATCH cancels their newest pending request (it takes no id),
// so only that one can be offered for cancelling.
export function cancellableWithdrawalId(withdrawals: Withdrawal[]): string | null {
  const pending = withdrawals
    .filter((w) => w.status === 'pending')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return pending[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Renewal requests (RENEWAL_REQUEST_SELECT in
// apps/api/src/investment-renewal-request/investment-renewal-request.service.ts)
// ---------------------------------------------------------------------------

export type RenewalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type RenewalRequest = {
  id: string;
  status: RenewalStatus;
  // The extra months asked for (staff may change it when approving).
  requestedPeriodMonths: number;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  investmentId: string;
  investment: {
    id: string;
    initialAmount: string;
    currentAmount: string;
    status: InvestmentStatus;
    agreementEndDate: string | null;
    project: { id: string; name: string };
  };
};

export const getRenewalRequests = cache((returnTo: string) =>
  getAll<RenewalRequest>('/investment-renewal-request', 'sortBy=createdAt&sortOrder=desc', returnTo),
);

// ---------------------------------------------------------------------------
// Notifications (investor-notification.service findAll). Read-only: the API
// has no route to mark one as read.
// ---------------------------------------------------------------------------

export const INVESTOR_NOTIFICATION_TYPES = [
  'investment_renewal',
  'monthly_profit_cycle_generated',
  'investor_activated',
  'investor_profile_updated',
  'investment_activated',
  'investor_selected_notification',
] as const;

export type InvestorNotificationType = (typeof INVESTOR_NOTIFICATION_TYPES)[number];

export type InvestorNotification = {
  id: string;
  type: InvestorNotificationType;
  title: string;
  message: string | null;
  referenceId: string | null;
  clickLink: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
};

export function getNotifications(query: URLSearchParams, returnTo: string): Promise<Page<InvestorNotification>> {
  return getPage<InvestorNotification>('/investor-notification', query, returnTo);
}

export type EditRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type EditRequest = {
  id: string;
  status: EditRequestStatus;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  editableInvestor: { address: string | null; profession: string | null; workplace: string | null } | null;
  editableNominee: { nomineeName: string | null; nomineePhone: string | null; relation: string | null } | null;
};

// Newest first; the profile page shows the latest few.
export const getEditRequests = cache(async (returnTo: string) => {
  const res = await getJson<Page<EditRequest>>(
    '/investor/edit-requests?sortBy=createdAt&sortOrder=desc&limit=10',
    returnTo,
  );
  return res?.data ?? [];
});

// The portal is for approved investors. Staff go to the staff home; anyone
// without an approved account goes to /verification, which shows the form,
// the application under review, or the rejected application to fix.
export async function requireInvestor(
  returnTo: string,
): Promise<{ user: SessionUser; profile: InvestorProfile }> {
  const user = await requireSessionUser(returnTo);
  if (user.role !== 'INVESTOR') redirect('/');
  const profile = await getProfile(returnTo);
  if (!profile || isApplication(profile.status)) redirect('/verification');
  return { user, profile };
}
