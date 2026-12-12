import type { Metadata } from 'next';
import Link from 'next/link';
import { SimplePagination, UUID_RE, linkClass, one, pageParam } from '@/app/admin/payouts/ui';
import { INVESTOR_NOTIFICATION_LABEL } from '@/components/dashboard/labels';
import { FormCard } from '@/components/dashboard/form';
import { Badge, Card, EmptyState, PageHeader, Table, td, th } from '@/components/dashboard/ui';
import { getInvestor, requireStaff } from '@/lib/admin';
import { formatDate, formatTime } from '@/lib/format';
import { INVESTOR_NOTIFICATION_TYPES, type InvestorNotificationType } from '@/lib/investor';
import { PAGE_SIZE } from '@/lib/list-query';
import { listInvestorNotifications } from '@/lib/requests';
import { SendForm, type Recipient } from './send-form';

export const metadata: Metadata = {
  title: 'Messages to investors · HoneyComb Admin',
};

const PATH = '/admin/investor-messages';

const isType = (v: string | undefined): v is InvestorNotificationType =>
  !!v && (INVESTOR_NOTIFICATION_TYPES as readonly string[]).includes(v);

const fieldClass =
  'h-10 rounded-md border border-hairline bg-white px-3 text-sm text-ink outline-none placeholder:text-placeholder focus:border-black';

export default async function InvestorMessagesPage(props: PageProps<'/admin/investor-messages'>) {
  await requireStaff(PATH);
  const params = await props.searchParams;
  const search = (one(params.q) ?? '').trim().slice(0, 150);
  const rawType = one(params.type);
  // Staff messages by default; "all" shows everything in investors' feeds.
  const type: InvestorNotificationType | 'all' =
    rawType === 'all' ? 'all' : isType(rawType) ? rawType : 'investor_selected_notification';
  const rawInvestor = one(params.investor);
  const investorId = rawInvestor && UUID_RE.test(rawInvestor) ? rawInvestor : undefined;
  const page = pageParam(params.page);

  const [{ data: rows, meta }, investor] = await Promise.all([
    listInvestorNotifications(
      new URLSearchParams({
        ...(search && { search }),
        ...(type !== 'all' && { type }),
        ...(investorId && { investorId }),
        sortBy: 'createdAt',
        sortOrder: 'desc',
        page: String(page),
        limit: String(PAGE_SIZE),
      }),
      PATH,
    ),
    investorId ? getInvestor(investorId, PATH) : Promise.resolve(null),
  ]);

  // ?investor= from an investor's page starts the form with them chosen.
  const initial: Recipient[] = investor ? [{ id: investor.id, fullname: investor.fullname, email: investor.user.email }] : [];

  const query = { ...(search && { q: search }), type, ...(investorId && { investor: investorId }) };
  const hrefFor = (p: number) => `${PATH}?${new URLSearchParams({ ...query, page: String(p) })}`;
  const filtered = !!(search || type !== 'investor_selected_notification' || investorId);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Messages to investors"
        description="Send a notification to chosen investors. It appears in their portal’s notification list."
      />

      <FormCard title="New message" description="The same title and message go to every investor you add.">
        <SendForm key={investor?.id ?? 'none'} initial={initial} />
      </FormCard>

      <Card title="Sent to investors" description="What’s in investors’ notification lists, newest first.">
        <form method="get" action={PATH} className="flex flex-col gap-2 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center">
          {investorId && <input type="hidden" name="investor" value={investorId} />}
          <label htmlFor="msg-q" className="sr-only">
            Search
          </label>
          <input
            id="msg-q"
            name="q"
            type="search"
            defaultValue={search}
            maxLength={150}
            placeholder="Title or message"
            className={`${fieldClass} w-full sm:w-72`}
          />
          <label htmlFor="msg-type" className="sr-only">
            Type
          </label>
          <select id="msg-type" name="type" defaultValue={type} className={fieldClass}>
            <option value="all">All types</option>
            {INVESTOR_NOTIFICATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === 'investor_selected_notification' ? 'Sent by staff' : INVESTOR_NOTIFICATION_LABEL[t]}
              </option>
            ))}
          </select>
          <button type="submit" className="h-10 rounded-md border border-emphasis px-4 text-sm leading-5 text-ink hover:bg-surface">
            Apply
          </button>
          {filtered && (
            <Link href={PATH} className="flex h-10 items-center text-sm leading-5 text-muted underline">
              Clear
            </Link>
          )}
        </form>
        {investorId && (
          <p className="border-b border-hairline px-5 py-3 text-sm leading-5 text-muted">
            Showing notifications for {investor?.fullname ?? 'one investor'} only.
          </p>
        )}

        {rows.length === 0 ? (
          <EmptyState title="Nothing here" body={filtered ? 'Try another search or type.' : 'No messages have been sent yet.'} />
        ) : (
          <Table
            minWidth={860}
            head={
              <tr>
                <th className={th}>Investor</th>
                <th className={th}>Notification</th>
                <th className={th}>Sent</th>
              </tr>
            }
          >
            {rows.map((n) => (
              <tr key={n.id}>
                <td className={td}>
                  <Link href={`/admin/investors/${n.investor.id}`} className={linkClass}>
                    {n.investor.fullname}
                  </Link>
                </td>
                <td className={td}>
                  <div className="flex max-w-[460px] flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone="outline">
                        {n.type === 'investor_selected_notification' ? 'Sent by staff' : INVESTOR_NOTIFICATION_LABEL[n.type]}
                      </Badge>
                      <span className="font-semibold break-words">{n.title}</span>
                    </span>
                    {n.message && <span className="text-xs leading-4 break-words whitespace-pre-line text-muted">{n.message}</span>}
                    {n.clickLink && <span className="text-xs leading-4 break-all text-muted">Link: {n.clickLink}</span>}
                  </div>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  {formatDate(n.createdAt)}
                  <span className="block text-xs leading-4 text-muted">{formatTime(n.createdAt)}</span>
                </td>
              </tr>
            ))}
          </Table>
        )}

        <SimplePagination hrefFor={hrefFor} page={page} totalPages={meta.totalPages} total={meta.total} noun={['notification', 'notifications']} />
      </Card>
    </>
  );
}
