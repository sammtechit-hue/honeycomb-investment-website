import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { INVESTMENT_STATUS, StatusBadge } from '@/components/admin/labels';
import { RENEWAL_STATUS, monthsLabel, payoutLabel } from '@/components/dashboard/labels';
import { Card, Notice, PageHeader } from '@/components/dashboard/ui';
import { requireStaff } from '@/lib/admin';
import { formatDate } from '@/lib/format';
import { getRenewal } from '@/lib/requests';
import { HistoryLink } from '../../audit/ui';
import { RenewalReview } from './renewal-review';

export const metadata: Metadata = {
  title: 'Renewal · HoneyComb Admin',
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

export default async function AdminRenewalPage(props: PageProps<'/admin/renewals/[id]'>) {
  const { id } = await props.params;
  const returnTo = `/admin/renewals/${id}`;
  const user = await requireStaff(returnTo);
  if (!UUID_RE.test(id)) notFound();

  const r = await getRenewal(id, returnTo);
  if (!r) notFound();
  const { investment } = r;
  const currentMonths = investment.investmentPeriodMonths ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Renewal"
        title={`${monthsLabel(r.requestedPeriodMonths)} more in ${investment.project.name}`}
        description={`Requested ${formatDate(r.createdAt)} by ${investment.investor.fullname}`}
        actions={
          <>
            <StatusBadge labels={RENEWAL_STATUS} status={r.status} />
            <HistoryLink role={user.role} targetId={r.id} />
          </>
        }
      />

      {r.status === 'pending' &&
        (investment.status === 'active' ? (
          <Card title="Review">
            <div className="p-5">
              <RenewalReview
                id={r.id}
                requestedMonths={r.requestedPeriodMonths}
                currentMonths={currentMonths}
                disbursementPeriod={investment.disbursementPeriod}
              />
            </div>
          </Card>
        ) : (
          <Notice title="Can’t be approved">
            The investment is no longer active, so it can’t be renewed. You can still reject the request.
            <div className="pt-3">
              <RenewalReview
                id={r.id}
                requestedMonths={r.requestedPeriodMonths}
                currentMonths={currentMonths}
                disbursementPeriod={investment.disbursementPeriod}
                canApprove={false}
              />
            </div>
          </Notice>
        ))}

      <Card title="Request">
        <Details
          items={[
            ['Months asked for', monthsLabel(r.requestedPeriodMonths)],
            ['Requested on', formatDate(r.createdAt)],
            ['Term when requested', monthsLabel(r.previousPeriodMonths)],
            ['Agreement end when requested', formatDate(r.previousAgreementEndDate)],
            ['Reviewed on', r.reviewedAt ? formatDate(r.reviewedAt) : null],
            ['Reason given to investor', r.rejectionReason],
            ['Internal note', r.adminNote],
          ]}
        />
      </Card>

      <Card title="Investment">
        <Details
          items={[
            [
              'Investor',
              <Link key="investor" href={`/admin/investors/${investment.investor.id}`} className={link}>
                {investment.investor.fullname}
              </Link>,
            ],
            [
              'Project',
              <Link key="investment" href={`/admin/investments/${r.investmentId}`} className={link}>
                {investment.project.name}
              </Link>,
            ],
            ['Status', <StatusBadge key="status" labels={INVESTMENT_STATUS} status={investment.status} />],
            ['Profit paid', payoutLabel(investment.disbursementPeriod)],
            ['Term now', investment.investmentPeriodMonths ? monthsLabel(investment.investmentPeriodMonths) : null],
            ['Agreement ends', investment.agreementEndDate ? formatDate(investment.agreementEndDate) : null],
          ]}
        />
      </Card>
    </>
  );
}
