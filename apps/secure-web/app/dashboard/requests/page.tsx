import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionButton } from '@/components/admin/action-button';
import { rowActionClass } from '@/components/dashboard/form';
import { RenewalStatusBadge, monthsLabel } from '@/components/dashboard/labels';
import { Card, EmptyState, Notice, PageHeader, Table, td, tdNum, th, thNum } from '@/components/dashboard/ui';
import { WithdrawalTable, withdrawalStep } from '@/components/dashboard/withdrawals';
import { formatDate, formatTaka } from '@/lib/format';
import {
  OPEN_WITHDRAWAL_STATUSES,
  cancellableWithdrawalId,
  getRenewalRequests,
  getWithdrawals,
  requireInvestor,
} from '@/lib/investor';

export const metadata: Metadata = {
  title: 'Withdrawals and renewals · HoneyComb Investor',
};

const PATH = '/dashboard/requests';

// Every withdrawal and renewal the investor has asked for. New requests are
// made from the investment they belong to.
export default async function RequestsPage() {
  await requireInvestor(PATH);
  const [withdrawals, renewals] = await Promise.all([getWithdrawals(PATH), getRenewalRequests(PATH)]);
  const open = withdrawals.filter((w) => OPEN_WITHDRAWAL_STATUSES.includes(w.status));
  const cancellableId = cancellableWithdrawalId(withdrawals);
  const cancellable = open.find((w) => w.id === cancellableId);

  return (
    <>
      <PageHeader
        eyebrow="Portfolio"
        title="Withdrawals and renewals"
        description="To take money out or extend an investment, open it from My investments."
        actions={
          <Link href="/dashboard/investments" className={rowActionClass}>
            My investments
          </Link>
        }
      />

      {open.map((w) => (
        <Notice key={w.id} title={`${formatTaka(w.requestedAmount)} from ${w.investment.project.name}`}>
          <span className="block">{withdrawalStep(w)}</span>
          {w.id === cancellable?.id && (
            <span className="mt-3 block">
              <ActionButton
                endpoint="/api/withdrawal-request"
                method="PATCH"
                body={{ status: 'cancelled' }}
                label="Cancel request"
                pendingLabel="Cancelling…"
                confirm="Cancel this withdrawal request?"
                variant="secondary"
              />
            </span>
          )}
        </Notice>
      ))}

      <Card title="Withdrawals">
        {withdrawals.length === 0 ? (
          <EmptyState
            title="No withdrawals yet"
            body="When you ask to take money out of an investment, the request and its notice period show here."
          />
        ) : (
          <WithdrawalTable withdrawals={withdrawals} showProject />
        )}
      </Card>

      <Card title="Renewal requests">
        {renewals.length === 0 ? (
          <EmptyState
            title="No renewal requests yet"
            body="When you ask to extend an investment beyond its agreement end date, the request shows here."
          />
        ) : (
          <Table
            minWidth={760}
            head={
              <tr>
                <th className={th}>Investment</th>
                <th className={thNum}>Extend by</th>
                <th className={th}>Requested</th>
                <th className={th}>Status</th>
              </tr>
            }
          >
            {renewals.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  <Link href={`/dashboard/investments/${r.investmentId}`} className={rowActionClass}>
                    {r.investment.project.name}
                  </Link>
                  <span className="block text-xs leading-4 text-muted">
                    Agreement ends {formatDate(r.investment.agreementEndDate)}
                  </span>
                </td>
                <td className={tdNum}>{monthsLabel(r.requestedPeriodMonths)}</td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(r.createdAt)}</td>
                <td className={td}>
                  <RenewalStatusBadge status={r.status} />
                  {r.reviewedAt && (
                    <span className="mt-1 block text-xs leading-4 text-muted">Reviewed {formatDate(r.reviewedAt)}</span>
                  )}
                  {r.status === 'rejected' && r.rejectionReason && (
                    <span className="mt-1 block text-xs leading-4 text-secondary">{r.rejectionReason}</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
