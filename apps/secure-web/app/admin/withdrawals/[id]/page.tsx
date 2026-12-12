import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { INVESTMENT_STATUS, StatusBadge } from '@/components/admin/labels';
import { WITHDRAWAL_STATUS } from '@/components/dashboard/labels';
import { Badge, Card, Notice, PageHeader } from '@/components/dashboard/ui';
import { requireStaff } from '@/lib/admin';
import { daysUntil, formatDate, formatTaka } from '@/lib/format';
import { getWithdrawal, type AdminWithdrawal } from '@/lib/requests';
import { withdrawalNoticeDays } from '@/lib/withdrawal-rules';
import { HistoryLink } from '../../audit/ui';
import { WithdrawalActions } from './withdrawal-actions';

export const metadata: Metadata = {
  title: 'Withdrawal · HoneyComb Admin',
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

// What happens next, in one line, for the status the request is in.
function nextStepText(w: AdminWithdrawal): string {
  const days = daysUntil(w.noticePeriodEnd);
  switch (w.status) {
    case 'pending':
      return 'Waiting for review. Approving it starts the notice period; profit keeps counting until it ends.';
    case 'notice_period':
      return days !== null && days > 0
        ? `In notice until ${formatDate(w.noticePeriodEnd)} (${days} ${days === 1 ? 'day' : 'days'} left). Mark it ready once the notice ends.`
        : `The notice period ended on ${formatDate(w.noticePeriodEnd)}. Mark it ready to add the payout to the next bank batch.`;
    case 'ready':
      return w.paidDisbursementItem?.isDisbursed
        ? 'The bank batch has paid it out. Mark the request paid to take the money off the investment.'
        : 'The payout is queued. Add it to a bank batch, and mark the request paid once the bank confirms.';
    case 'paid':
      return 'Paid. The amount has come off the investment.';
    case 'cancelled':
      return 'Cancelled. Nothing was paid.';
    case 'rejected':
      return 'Rejected. Nothing was paid.';
  }
}

export default async function AdminWithdrawalPage(props: PageProps<'/admin/withdrawals/[id]'>) {
  const { id } = await props.params;
  const returnTo = `/admin/withdrawals/${id}`;
  const user = await requireStaff(returnTo);
  if (!UUID_RE.test(id)) notFound();

  const w = await getWithdrawal(id, returnTo);
  if (!w) notFound();
  const { investment } = w;
  const item = w.paidDisbursementItem;
  const open = w.status === 'pending' || w.status === 'notice_period' || w.status === 'ready';
  const standardNoticeDays = withdrawalNoticeDays(Number(w.requestedAmount));

  return (
    <>
      <PageHeader
        eyebrow="Withdrawal"
        title={`${formatTaka(w.requestedAmount)} from ${investment.project.name}`}
        description={`Requested ${formatDate(w.requestDate)} by ${investment.investor.fullname}`}
        actions={
          <>
            <StatusBadge labels={WITHDRAWAL_STATUS} status={w.status} />
            <HistoryLink role={user.role} targetId={w.id} />
          </>
        }
      />

      <Notice title="Next step">{nextStepText(w)}</Notice>

      {open && (
        <Card title="Actions">
          <div className="p-5">
            <WithdrawalActions
              id={w.id}
              status={w.status}
              noticePeriodDays={w.noticePeriodDays}
              standardNoticeDays={standardNoticeDays}
              requestedAmount={w.requestedAmount}
              payoutDisbursed={item ? item.isDisbursed : null}
            />
          </div>
        </Card>
      )}

      <Card title="Request">
        <Details
          items={[
            ['Amount', formatTaka(w.requestedAmount)],
            ['Requested on', formatDate(w.requestDate)],
            [
              'Notice period',
              <>
                {w.noticePeriodDays} days, ends {formatDate(w.noticePeriodEnd)}
                {w.noticePeriodDays !== standardNoticeDays && (
                  <span className="block text-xs leading-4 text-muted">Standard for this amount: {standardNoticeDays} days</span>
                )}
              </>,
            ],
            ['Reason for notice change', w.overrideReason],
            ['Planned payout date', w.disbursementDate ? formatDate(w.disbursementDate) : null],
            ['Approved on', w.reviewedAt ? formatDate(w.reviewedAt) : null],
            ...(w.cancelReason ? ([['Reason given to investor', w.cancelReason]] as [string, ReactNode][]) : []),
          ]}
        />
      </Card>

      {(w.finalRoiAmount !== null || item) && (
        <Card title="Payout">
          <Details
            items={[
              ['Total to pay', w.finalRoiAmount !== null ? formatTaka(w.finalRoiAmount) : null],
              [
                'Profit for the notice period',
                w.finalRoiAmount !== null
                  ? `${formatTaka(Number(w.finalRoiAmount) - Number(w.requestedAmount))} over ${w.finalRoiDays ?? 0} days`
                  : null,
              ],
              [
                'Payout item',
                item ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {formatTaka(item.amount)}
                    {item.isDisbursed ? <Badge tone="success">Paid out</Badge> : <Badge tone="warning">Not paid out yet</Badge>}
                  </span>
                ) : null,
              ],
              [
                'Bank batch',
                item?.batchId ? (
                  <Link href={`/admin/payouts/batches/${item.batchId}`} className={link}>
                    View batch
                  </Link>
                ) : item ? (
                  <Link href="/admin/payouts/items" className={link}>
                    Not in a batch yet
                  </Link>
                ) : null,
              ],
            ]}
          />
        </Card>
      )}

      <Card title="Investment">
        <Details
          items={[
            [
              'Investor',
              <Link key="investor" href={`/admin/investors/${investment.investorId}`} className={link}>
                {investment.investor.fullname}
              </Link>,
            ],
            ['Contact', [investment.investor.user.email, investment.investor.user.phone].filter(Boolean).join(' · ')],
            [
              'Project',
              <Link key="investment" href={`/admin/investments/${investment.id}`} className={link}>
                {investment.project.name}
              </Link>,
            ],
            ['Status', <StatusBadge key="status" labels={INVESTMENT_STATUS} status={investment.status} />],
            ['Initial amount', formatTaka(investment.initialAmount)],
            ['Still invested', formatTaka(investment.currentAmount)],
            ['Withdrawn so far', formatTaka(investment.withdrawnAmount)],
            ['Invested on', investment.investmentDate ? formatDate(investment.investmentDate) : null],
          ]}
        />
      </Card>
    </>
  );
}
