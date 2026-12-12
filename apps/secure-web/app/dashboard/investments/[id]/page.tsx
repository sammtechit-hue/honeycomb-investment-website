import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ActionButton } from '@/components/admin/action-button';
import { FormCard, primaryButtonClass } from '@/components/dashboard/form';
import {
  InvestmentStatusBadge,
  PaymentStatusBadge,
  RenewalStatusBadge,
  WithdrawalStatusBadge,
  monthsLabel,
  payoutLabel,
  rateLabel,
} from '@/components/dashboard/labels';
import { Card, Notice, PageHeader, StatCard, Table, td, tdNum, th, thNum } from '@/components/dashboard/ui';
import { WithdrawalTable } from '@/components/dashboard/withdrawals';
import { daysUntil, formatDate, formatTaka, sumTaka } from '@/lib/format';
import {
  OPEN_WITHDRAWAL_STATUSES,
  cancellableWithdrawalId,
  getInvestments,
  getLedger,
  getRenewalRequests,
  getWithdrawals,
  requireInvestor,
  type Withdrawal,
} from '@/lib/investor';
import { payoutState } from '@/lib/payout-progress';
import { RenewForm, WithdrawForm } from './request-forms';
import { withdrawalStep } from '@/components/dashboard/withdrawals';

export const metadata: Metadata = {
  title: 'Investment · HoneyComb Investor',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const link = 'underline decoration-rule underline-offset-2 hover:decoration-black';

function Details({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
      {items.map(([term, value]) => (
        <div key={term} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs leading-4 tracking-[0.6px] text-muted uppercase">{term}</dt>
          <dd className="text-sm leading-5 break-words text-ink">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

// One investment: its terms, where its money stands, and the requests the
// investor can make on it (withdraw, renew).
export default async function InvestmentPage(props: PageProps<'/dashboard/investments/[id]'>) {
  const { id } = await props.params;
  const returnTo = `/dashboard/investments/${id}`;
  await requireInvestor(returnTo);
  if (!UUID_RE.test(id)) notFound();

  // The API only returns the signed-in investor's own investments, so
  // someone else's id is simply not found.
  const [investments, withdrawals, renewals, ledger] = await Promise.all([
    getInvestments(returnTo),
    getWithdrawals(returnTo),
    getRenewalRequests(returnTo),
    getLedger(returnTo),
  ]);
  const investment = investments.find((i) => i.id === id);
  if (!investment) notFound();

  const own = <T extends { investmentId: string }>(rows: T[]) => rows.filter((r) => r.investmentId === id);
  const myWithdrawals = own(withdrawals);
  const myRenewals = own(renewals);
  const rows = own(ledger);
  const profitPaid = sumTaka(rows.filter((r) => payoutState(r) === 'paid').map((r) => r.profitAmount));
  const profitAwaiting = sumTaka(rows.filter((r) => payoutState(r) !== 'paid').map((r) => r.profitAmount));

  const active = investment.status === 'active';
  const started = active || investment.status === 'closed';
  const openWithdrawal = myWithdrawals.find((w) => OPEN_WITHDRAWAL_STATUSES.includes(w.status));
  const pendingRenewal = myRenewals.find((r) => r.status === 'pending');
  const lastRenewal = myRenewals[0];
  const daysLeft = daysUntil(investment.agreementEndDate);

  return (
    <>
      <PageHeader
        eyebrow="Investment"
        title={`${formatTaka(investment.initialAmount)} in ${investment.project.name}`}
        description={
          started
            ? `Started ${formatDate(investment.investmentDate)}. Agreement ends ${formatDate(investment.agreementEndDate)}.`
            : 'Waiting to be activated by HoneyComb.'
        }
        actions={
          <>
            <InvestmentStatusBadge status={investment.status} />
            {!investment.incomingPayments && investment.status === 'pending' && (
              <Link href={`/dashboard/investments/${investment.id}/pay`} className={primaryButtonClass}>
                Submit payment
              </Link>
            )}
          </>
        }
      />

      {started && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Still invested" value={formatTaka(investment.currentAmount)} hint="Earning profit each month" />
          <StatCard label="Withdrawn" value={formatTaka(investment.withdrawnAmount)} hint="Paid back to you" />
          <StatCard label="Profit paid" value={formatTaka(profitPaid)} hint="Paid into your bank account" />
          <StatCard
            label="Profit awaiting payout"
            value={formatTaka(profitAwaiting)}
            hint={
              <Link href={`/dashboard/profit?investment=${investment.id}`} className={link}>
                See every month
              </Link>
            }
          />
        </div>
      )}

      <Card title="Terms">
        <Details
          items={[
            ['Project', investment.project.name],
            ['Amount', formatTaka(investment.initialAmount)],
            ['Rate', rateLabel(investment)],
            ['Profit payout', payoutLabel(investment.disbursementPeriod)],
            ['Term', investment.investmentPeriodMonths ? monthsLabel(investment.investmentPeriodMonths) : null],
            ['Investment date', started ? formatDate(investment.investmentDate) : null],
            [
              'Agreement ends',
              investment.agreementEndDate
                ? `${formatDate(investment.agreementEndDate)}${
                    active && daysLeft !== null ? (daysLeft > 0 ? ` (${daysLeft} days left)` : ' (ended)') : ''
                  }`
                : null,
            ],
            ['Payment', <PaymentStatusBadge key="payment" payment={investment.incomingPayments} />],
          ]}
        />
      </Card>

      {active && (
        <WithdrawSection
          investmentId={investment.id}
          available={Number(investment.currentAmount)}
          open={openWithdrawal}
          cancellableId={cancellableWithdrawalId(withdrawals)}
        />
      )}

      {active &&
        (pendingRenewal ? (
          <Notice title="Renewal requested">
            You asked on {formatDate(pendingRenewal.createdAt)} to extend this investment by{' '}
            {monthsLabel(pendingRenewal.requestedPeriodMonths)}. HoneyComb will review it.
          </Notice>
        ) : investment.investmentPeriodMonths && investment.agreementEndDate ? (
          <FormCard
            title="Renew this investment"
            description={
              <>
                Keep the money invested for longer on the same terms. HoneyComb reviews every renewal.
                {lastRenewal?.status === 'rejected' && (
                  <span className="mt-2 block text-ink">
                    Your last request ({formatDate(lastRenewal.createdAt)}) wasn’t approved
                    {lastRenewal.rejectionReason ? `: ${lastRenewal.rejectionReason}` : '.'}
                  </span>
                )}
              </>
            }
          >
            <RenewForm
              investmentId={investment.id}
              disbursementPeriod={investment.disbursementPeriod}
              currentMonths={investment.investmentPeriodMonths}
            />
          </FormCard>
        ) : (
          <Notice title="Renewal isn’t available yet">
            This investment has no term or end date on record. Contact HoneyComb support to renew it.
          </Notice>
        ))}

      {myWithdrawals.length > 0 && (
        <Card title="Withdrawals" description="Requests to take money out of this investment">
          <WithdrawalTable withdrawals={myWithdrawals} />
        </Card>
      )}

      {myRenewals.length > 0 && (
        <Card title="Renewal requests">
          <Table
            minWidth={640}
            head={
              <tr>
                <th className={th}>Requested</th>
                <th className={thNum}>Extra months</th>
                <th className={th}>Status</th>
                <th className={th}>Reviewed</th>
              </tr>
            }
          >
            {myRenewals.map((r) => (
              <tr key={r.id}>
                <td className={`${td} whitespace-nowrap`}>{formatDate(r.createdAt)}</td>
                <td className={tdNum}>{r.requestedPeriodMonths}</td>
                <td className={td}>
                  <RenewalStatusBadge status={r.status} />
                  {r.status === 'rejected' && r.rejectionReason && (
                    <span className="mt-1 block text-xs leading-4 text-secondary">{r.rejectionReason}</span>
                  )}
                </td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(r.reviewedAt)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <p className="text-sm leading-5 text-muted">
        <Link href="/dashboard/investments" className={link}>
          Back to my investments
        </Link>
      </p>
    </>
  );
}

function WithdrawSection({
  investmentId,
  available,
  open,
  cancellableId,
}: {
  investmentId: string;
  available: number;
  open: Withdrawal | undefined;
  cancellableId: string | null;
}) {
  if (open) {
    return (
      <Card title="Withdrawal in progress" action={<WithdrawalStatusBadge status={open.status} />}>
        <div className="flex flex-col gap-4 p-5">
          <p className="text-sm leading-5 text-ink">
            {formatTaka(open.requestedAmount)} requested on {formatDate(open.requestDate)}.{' '}
            {withdrawalStep(open)}
          </p>
          {open.overrideReason && (
            <p className="text-sm leading-5 text-secondary">Note from HoneyComb: {open.overrideReason}</p>
          )}
          {open.status === 'pending' &&
            (open.id === cancellableId ? (
              <div className="self-start">
                <ActionButton
                  endpoint="/api/withdrawal-request"
                  method="PATCH"
                  body={{ status: 'cancelled' }}
                  label="Cancel request"
                  pendingLabel="Cancelling…"
                  confirm="Cancel this withdrawal request?"
                  variant="secondary"
                />
              </div>
            ) : (
              <p className="text-sm leading-5 text-muted">
                You have a newer pending request on another investment, and only the newest can be cancelled here.
                Contact HoneyComb support to cancel this one.
              </p>
            ))}
        </div>
      </Card>
    );
  }
  if (available <= 0) return null;
  return (
    <FormCard
      title="Withdraw money"
      description="Take some or all of your money out. It’s paid to your bank account after a notice period, together with the profit for that period."
    >
      <WithdrawForm investmentId={investmentId} available={available} />
    </FormCard>
  );
}
