import type { Metadata } from 'next';
import Link from 'next/link';
import { SimplePagination, UUID_RE, linkClass, one, pageParam } from '@/app/admin/payouts/ui';
import { Badge, Card, EmptyState, PageHeader, StatCard, Table, td, tdNum, th, thNum } from '@/components/dashboard/ui';
import { getInvestor, requireStaff } from '@/lib/admin';
import { formatCycle, formatRate, formatTaka, sumTaka } from '@/lib/format';
import { PAGE_SIZE } from '@/lib/list-query';
import { listLedger } from '@/lib/payouts';

export const metadata: Metadata = {
  title: 'Profit ledger · HoneyComb Admin',
};

const PATH = '/admin/profit-ledger';
const STATUSES = ['accrued', 'disbursed'] as const;
type LedgerStatus = (typeof STATUSES)[number];
const STATUS_LABEL: Record<LedgerStatus, string> = { accrued: 'Not paid yet', disbursed: 'Paid out' };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const fieldClass =
  'h-10 rounded-md border border-hairline bg-white px-3 text-sm text-ink outline-none placeholder:text-placeholder focus:border-black';

const isStatus = (v: string | undefined): v is LedgerStatus => !!v && (STATUSES as readonly string[]).includes(v);
const dateParam = (v: string | undefined) => (v && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);

export default async function ProfitLedgerPage(props: PageProps<'/admin/profit-ledger'>) {
  await requireStaff(PATH);
  const params = await props.searchParams;
  const search = (one(params.q) ?? '').trim().slice(0, 150);
  const rawStatus = one(params.status);
  const status = isStatus(rawStatus) ? rawStatus : undefined;
  let from = dateParam(one(params.from));
  let to = dateParam(one(params.to));
  // The API refuses a range that ends before it starts.
  if (from && to && to < from) [from, to] = [to, from];
  const rawInvestor = one(params.investor);
  const investorId = rawInvestor && UUID_RE.test(rawInvestor) ? rawInvestor : undefined;
  const page = pageParam(params.page);

  const [{ data: rows, meta }, investor] = await Promise.all([
    listLedger(
      new URLSearchParams({
        ...(search && { search }),
        ...(status && { payoutStatus: status }),
        ...(from && { periodFrom: from }),
        ...(to && { periodTo: to }),
        ...(investorId && { investorId }),
        sortBy: 'periodMonth',
        sortOrder: 'desc',
        page: String(page),
        limit: String(PAGE_SIZE),
      }),
      PATH,
    ),
    investorId ? getInvestor(investorId, PATH) : Promise.resolve(null),
  ]);

  const query = {
    ...(search && { q: search }),
    ...(status && { status }),
    ...(from && { from }),
    ...(to && { to }),
    ...(investorId && { investor: investorId }),
  };
  const hrefFor = (p: number) => `${PATH}?${new URLSearchParams({ ...query, page: String(p) })}`;
  const filtered = Object.keys(query).length > 0;
  const pageTotal = sumTaka(rows.map((r) => r.profitAmount));

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Profit ledger"
        description="Every profit cycle booked by the monthly run, with the rate used and whether it has been paid out."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Cycles found" value={meta.total} hint={filtered ? 'Matching the filters' : 'All booked cycles with profit'} />
        <StatCard label="Profit on this page" value={formatTaka(pageTotal)} hint={`${rows.length} of ${meta.total} cycles`} />
      </div>

      <Card>
        <form method="get" action={PATH} className="flex flex-col gap-2 border-b border-hairline px-5 py-4 lg:flex-row lg:flex-wrap lg:items-end">
          {investorId && <input type="hidden" name="investor" value={investorId} />}
          <div className="flex flex-col gap-1">
            <label htmlFor="ledger-q" className="text-xs leading-4 text-muted">
              Project
            </label>
            <input
              id="ledger-q"
              name="q"
              type="search"
              defaultValue={search}
              maxLength={150}
              placeholder="Project name"
              className={`${fieldClass} w-full lg:w-56`}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ledger-status" className="text-xs leading-4 text-muted">
              Payout
            </label>
            <select id="ledger-status" name="status" defaultValue={status ?? ''} className={fieldClass}>
              <option value="">Any</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ledger-from" className="text-xs leading-4 text-muted">
              Cycle starts on or after
            </label>
            <input id="ledger-from" name="from" type="date" defaultValue={from} className={fieldClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ledger-to" className="text-xs leading-4 text-muted">
              Cycle ends on or before
            </label>
            <input id="ledger-to" name="to" type="date" defaultValue={to} className={fieldClass} />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="h-10 rounded-md border border-emphasis px-4 text-sm leading-5 text-ink hover:bg-surface">
              Apply
            </button>
            {filtered && (
              <Link href={PATH} className="flex h-10 items-center text-sm leading-5 text-muted underline">
                Clear
              </Link>
            )}
          </div>
        </form>
        {investorId && (
          <p className="border-b border-hairline px-5 py-3 text-sm leading-5 text-muted">
            Showing cycles for {investor?.fullname ?? 'one investor'} only.
          </p>
        )}

        {rows.length === 0 ? (
          <EmptyState
            title="No profit cycles found"
            body={filtered ? 'Try other filters.' : 'Cycles appear here once the monthly profit run has booked them.'}
          />
        ) : (
          <Table
            minWidth={1000}
            head={
              <tr>
                <th className={th}>Investor</th>
                <th className={th}>Project</th>
                <th className={th}>Cycle</th>
                <th className={thNum}>Invested</th>
                <th className={thNum}>Rate</th>
                <th className={thNum}>Profit</th>
                <th className={th}>Payout</th>
              </tr>
            }
          >
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  <Link href={`/admin/investors/${r.investment.investorId}`} className={linkClass}>
                    {r.investment.investor.fullname}
                  </Link>
                </td>
                <td className={td}>
                  <Link href={`/admin/investments/${r.investmentId}`} className="underline decoration-rule underline-offset-2 hover:decoration-black">
                    {r.investment.project.name}
                  </Link>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  {formatCycle(r.cycleStart, r.cycleEnd)}
                  <span className="block text-xs leading-4 text-muted">{r.daysCounted} days</span>
                </td>
                <td className={tdNum}>{formatTaka(r.principalAmount)}</td>
                <td className={tdNum}>{formatRate(r.rateApplied)}</td>
                <td className={tdNum}>{formatTaka(r.profitAmount)}</td>
                <td className={td}>
                  {r.payoutStatus === 'disbursed' ? (
                    <Badge tone="success">{STATUS_LABEL.disbursed}</Badge>
                  ) : r.disbursementItem ? (
                    <span className="flex flex-col gap-1">
                      <Badge tone="warning">Payout prepared</Badge>
                      {r.disbursementItem.batchId && (
                        <Link
                          href={`/admin/payouts/batches/${r.disbursementItem.batchId}`}
                          className="text-xs leading-4 underline decoration-rule underline-offset-2 hover:decoration-black"
                        >
                          View batch
                        </Link>
                      )}
                    </span>
                  ) : (
                    <Badge tone="outline">{STATUS_LABEL.accrued}</Badge>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}

        <SimplePagination hrefFor={hrefFor} page={page} totalPages={meta.totalPages} total={meta.total} noun={['cycle', 'cycles']} />
      </Card>
    </>
  );
}
