import Link from 'next/link';
import { rowActionClass } from './form';
import { WithdrawalStatusBadge } from './labels';
import { Table, td, tdNum, th, thNum } from './ui';
import { formatDate, formatTaka } from '@/lib/format';
import type { Withdrawal } from '@/lib/investor';

// Where an open withdrawal is, in a sentence.
export function withdrawalStep(w: Pick<Withdrawal, 'status' | 'noticePeriodEnd' | 'noticePeriodDays' | 'disbursementDate'>) {
  switch (w.status) {
    case 'pending':
      return `HoneyComb will review it. The ${w.noticePeriodDays}-day notice period ends ${formatDate(w.noticePeriodEnd)}.`;
    case 'notice_period':
      return `Approved. The notice period ends ${formatDate(w.noticePeriodEnd)}; it’s paid after that.`;
    case 'ready':
      return w.disbursementDate
        ? `Being paid: due in your account around ${formatDate(w.disbursementDate)}.`
        : 'Being paid: it goes out with the next payout to your bank account.';
    default:
      return '';
  }
}

export function WithdrawalTable({ withdrawals, showProject = false }: { withdrawals: Withdrawal[]; showProject?: boolean }) {
  return (
    <Table
      minWidth={showProject ? 860 : 720}
      head={
        <tr>
          {showProject && <th className={th}>Investment</th>}
          <th className={thNum}>Amount</th>
          <th className={th}>Requested</th>
          <th className={th}>Notice ends</th>
          <th className={th}>Status</th>
        </tr>
      }
    >
      {withdrawals.map((w) => (
        <tr key={w.id}>
          {showProject && (
            <td className={td}>
              <Link href={`/dashboard/investments/${w.investmentId}`} className={rowActionClass}>
                {w.investment.project.name}
              </Link>
              <span className="block text-xs leading-4 text-muted">
                {formatTaka(w.investment.initialAmount)} invested
              </span>
            </td>
          )}
          <td className={tdNum}>{formatTaka(w.requestedAmount)}</td>
          <td className={`${td} whitespace-nowrap`}>{formatDate(w.requestDate)}</td>
          <td className={`${td} whitespace-nowrap`}>
            {formatDate(w.noticePeriodEnd)}
            <span className="block text-xs leading-4 text-muted">{w.noticePeriodDays} days</span>
          </td>
          <td className={td}>
            <WithdrawalStatusBadge status={w.status} />
            {(w.status === 'cancelled' || w.status === 'rejected') && w.cancelReason && (
              <span className="mt-1 block text-xs leading-4 text-secondary">{w.cancelReason}</span>
            )}
            {w.overrideReason && (
              <span className="mt-1 block text-xs leading-4 text-secondary">Note: {w.overrideReason}</span>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}
