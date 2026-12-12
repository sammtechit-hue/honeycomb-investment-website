import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge, optionsOf } from '@/components/admin/labels';
import { FilterBar, Pagination } from '@/components/admin/list-controls';
import { RENEWAL_STATUS, monthsLabel, payoutLabel } from '@/components/dashboard/labels';
import { Card, EmptyState, PageHeader, Table, td, th } from '@/components/dashboard/ui';
import { getActiveBusinessSettings, requireStaff } from '@/lib/admin';
import { formatDate } from '@/lib/format';
import type { RenewalStatus } from '@/lib/investor';
import { parseListQuery } from '@/lib/list-query';
import { listRenewals } from '@/lib/requests';
import { ReminderRunButton } from './reminder-run';

export const metadata: Metadata = {
  title: 'Renewals · HoneyComb Admin',
};

const PATH = '/admin/renewals';
const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const satisfies readonly RenewalStatus[];

const link = 'underline decoration-rule underline-offset-2 hover:decoration-black';

export default async function AdminRenewalsPage(props: PageProps<'/admin/renewals'>) {
  await requireStaff(PATH);
  const query = parseListQuery(await props.searchParams, STATUSES, 'pending', { sortBy: 'createdAt', sortOrder: 'desc' });
  const [{ data: renewals, meta }, settings] = await Promise.all([
    listRenewals(query.api, PATH),
    getActiveBusinessSettings(PATH),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Renewals"
        description="Investors asking to extend an active investment. Approving adds the months to the term and moves the agreement end date."
      />

      <Card
        title="Renewal reminders"
        description={
          settings
            ? `Investors are reminded ${settings.renewalReminderDays.join(', ')} days before their term ends (set in Settings).`
            : 'Reminder days are set in Settings.'
        }
      >
        <div className="p-5">
          <ReminderRunButton />
        </div>
      </Card>

      <Card>
        <div className="border-b border-hairline px-5 py-4">
          <FilterBar
            path={PATH}
            search={query.search}
            searchPlaceholder="Investor or project"
            status={query.status}
            statusOptions={optionsOf(RENEWAL_STATUS)}
          />
        </div>

        {renewals.length === 0 ? (
          <EmptyState
            title="No renewal requests found"
            body={query.search || query.status !== 'all' ? 'Try another search or status.' : 'No investor has asked to renew yet.'}
          />
        ) : (
          <Table
            minWidth={900}
            head={
              <tr>
                <th className={th}>Investor</th>
                <th className={th}>Project</th>
                <th className={th}>Asked for</th>
                <th className={th}>Current term</th>
                <th className={th}>Requested</th>
                <th className={th}>Status</th>
              </tr>
            }
          >
            {renewals.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  <Link href={`${PATH}/${r.id}`} className={`font-semibold ${link}`}>
                    {r.investment.investor.fullname}
                  </Link>
                </td>
                <td className={td}>
                  <Link href={`/admin/investments/${r.investmentId}`} className={link}>
                    {r.investment.project.name}
                  </Link>
                  <span className="block text-xs leading-4 text-muted">{payoutLabel(r.investment.disbursementPeriod)}</span>
                </td>
                <td className={`${td} whitespace-nowrap`}>{monthsLabel(r.requestedPeriodMonths)} more</td>
                <td className={`${td} whitespace-nowrap`}>
                  {monthsLabel(r.previousPeriodMonths)}
                  <span className="block text-xs leading-4 text-muted">ends {formatDate(r.previousAgreementEndDate)}</span>
                </td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(r.createdAt)}</td>
                <td className={td}>
                  <StatusBadge labels={RENEWAL_STATUS} status={r.status} />
                </td>
              </tr>
            ))}
          </Table>
        )}

        <Pagination path={PATH} query={query} page={query.page} totalPages={meta.totalPages} total={meta.total} />
      </Card>
    </>
  );
}
