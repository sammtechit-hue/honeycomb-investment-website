import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge, optionsOf } from '@/components/admin/labels';
import { FilterBar, Pagination } from '@/components/admin/list-controls';
import { WITHDRAWAL_STATUS } from '@/components/dashboard/labels';
import { Card, EmptyState, PageHeader, Table, td, tdNum, th, thNum } from '@/components/dashboard/ui';
import { requireStaff } from '@/lib/admin';
import { daysUntil, formatDate, formatTaka } from '@/lib/format';
import type { WithdrawalStatus } from '@/lib/investor';
import { parseListQuery } from '@/lib/list-query';
import { listWithdrawals } from '@/lib/requests';

export const metadata: Metadata = {
  title: 'Withdrawals · HoneyComb Admin',
};

const PATH = '/admin/withdrawals';
const STATUSES = [
  'pending',
  'notice_period',
  'ready',
  'paid',
  'cancelled',
  'rejected',
] as const satisfies readonly WithdrawalStatus[];

const link = 'underline decoration-rule underline-offset-2 hover:decoration-black';

export default async function AdminWithdrawalsPage(props: PageProps<'/admin/withdrawals'>) {
  await requireStaff(PATH);
  const query = parseListQuery(await props.searchParams, STATUSES, 'all', { sortBy: 'requestDate', sortOrder: 'desc' });
  const { data: withdrawals, meta } = await listWithdrawals(query.api, PATH);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Withdrawals"
        description="Investors asking for money back. Approve a request to start its notice period, mark it ready for payout once the notice ends, then mark it paid when the bank confirms."
      />

      <Card>
        <div className="border-b border-hairline px-5 py-4">
          <FilterBar
            path={PATH}
            search={query.search}
            searchPlaceholder="Investor, email, mobile or project"
            status={query.status}
            statusOptions={optionsOf(WITHDRAWAL_STATUS)}
          />
        </div>

        {withdrawals.length === 0 ? (
          <EmptyState
            title="No withdrawals found"
            body={query.search || query.status !== 'all' ? 'Try another search or status.' : 'No investor has asked for a withdrawal yet.'}
          />
        ) : (
          <Table
            minWidth={980}
            head={
              <tr>
                <th className={th}>Investor</th>
                <th className={th}>Investment</th>
                <th className={thNum}>Amount</th>
                <th className={th}>Requested</th>
                <th className={th}>Notice ends</th>
                <th className={th}>Status</th>
              </tr>
            }
          >
            {withdrawals.map((w) => {
              const days = daysUntil(w.noticePeriodEnd);
              return (
                <tr key={w.id}>
                  <td className={td}>
                    <Link href={`${PATH}/${w.id}`} className={`font-semibold ${link}`}>
                      {w.investment.investor.fullname}
                    </Link>
                    <span className="block text-xs leading-4 text-muted">{w.investment.investor.user.email}</span>
                  </td>
                  <td className={td}>
                    <Link href={`/admin/investments/${w.investmentId}`} className={link}>
                      {w.investment.project.name}
                    </Link>
                    <span className="block text-xs leading-4 text-muted">
                      {formatTaka(w.investment.currentAmount)} still invested
                    </span>
                  </td>
                  <td className={tdNum}>{formatTaka(w.requestedAmount)}</td>
                  <td className={`${td} whitespace-nowrap`}>{formatDate(w.requestDate)}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    {formatDate(w.noticePeriodEnd)}
                    <span className="block text-xs leading-4 text-muted">
                      {w.noticePeriodDays} days
                      {w.status === 'notice_period' && days !== null && (days > 0 ? ` · ${days} left` : ' · ended')}
                    </span>
                  </td>
                  <td className={td}>
                    <StatusBadge labels={WITHDRAWAL_STATUS} status={w.status} />
                  </td>
                </tr>
              );
            })}
          </Table>
        )}

        <Pagination path={PATH} query={query} page={query.page} totalPages={meta.totalPages} total={meta.total} />
      </Card>
    </>
  );
}
