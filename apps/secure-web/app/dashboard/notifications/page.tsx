import type { Metadata } from 'next';
import Link from 'next/link';
import { SimplePagination, linkClass, one, pageParam } from '@/app/admin/payouts/ui';
import { INVESTOR_NOTIFICATION_LABEL as TYPE_LABEL } from '@/components/dashboard/labels';
import { Badge, Card, EmptyState, PageHeader } from '@/components/dashboard/ui';
import { formatDate, formatTime } from '@/lib/format';
import { PAGE_SIZE } from '@/lib/list-query';
import {
  INVESTOR_NOTIFICATION_TYPES,
  getNotifications,
  requireInvestor,
  type InvestorNotification,
  type InvestorNotificationType,
} from '@/lib/investor';

export const metadata: Metadata = {
  title: 'Notifications · HoneyComb Investor',
};

const PATH = '/dashboard/notifications';

const isType = (v: string | undefined): v is InvestorNotificationType =>
  !!v && (INVESTOR_NOTIFICATION_TYPES as readonly string[]).includes(v);

const fieldClass =
  'h-10 rounded-md border border-hairline bg-white px-3 text-sm text-ink outline-none placeholder:text-placeholder focus:border-black';

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' });

// Links the API stores: portal paths (/dashboard/…), or any URL staff typed
// when sending a message. Anything else (another area's path) isn't linked.
function linkOf(n: InvestorNotification): { href: string; external: boolean } | null {
  const link = n.clickLink?.trim();
  if (!link) return null;
  if (link === '/dashboard' || link.startsWith('/dashboard/')) return { href: link, external: false };
  if (/^https?:\/\//i.test(link)) return { href: link, external: true };
  return null;
}

export default async function NotificationsPage(props: PageProps<'/dashboard/notifications'>) {
  await requireInvestor(PATH);
  const params = await props.searchParams;
  const search = (one(params.q) ?? '').trim().slice(0, 150);
  const rawType = one(params.type);
  const type = isType(rawType) ? rawType : undefined;
  const page = pageParam(params.page);

  const { data: notifications, meta } = await getNotifications(
    new URLSearchParams({
      ...(search && { search }),
      ...(type && { type }),
      sortBy: 'createdAt',
      sortOrder: 'desc',
      page: String(page),
      limit: String(PAGE_SIZE),
    }),
    PATH,
  );

  // Group the page by Bangladesh calendar day.
  const days: { key: string; label: string; items: InvestorNotification[] }[] = [];
  for (const n of notifications) {
    const key = dayKey.format(new Date(n.createdAt));
    const last = days.at(-1);
    if (last?.key === key) last.items.push(n);
    else days.push({ key, label: formatDate(n.createdAt), items: [n] });
  }

  const query = { ...(search && { q: search }), ...(type && { type }) };
  const hrefFor = (p: number) => `${PATH}?${new URLSearchParams({ ...query, page: String(p) })}`;
  const filtered = !!(search || type);

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        description="Updates about your account and investments: profit added, investments activated, renewal reminders and messages from HoneyComb."
      />

      <Card>
        <form method="get" action={PATH} className="flex flex-col gap-2 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center">
          <label htmlFor="notif-q" className="sr-only">
            Search
          </label>
          <input
            id="notif-q"
            name="q"
            type="search"
            defaultValue={search}
            maxLength={150}
            placeholder="Search notifications"
            className={`${fieldClass} w-full sm:w-72`}
          />
          <label htmlFor="notif-type" className="sr-only">
            Type
          </label>
          <select id="notif-type" name="type" defaultValue={type ?? ''} className={fieldClass}>
            <option value="">All types</option>
            {INVESTOR_NOTIFICATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-10 rounded-md border border-emphasis px-4 text-sm leading-5 text-ink hover:bg-surface"
          >
            Apply
          </button>
          {filtered && (
            <Link href={PATH} className="flex h-10 items-center text-sm leading-5 text-muted underline">
              Clear
            </Link>
          )}
        </form>

        {notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            body={filtered ? 'Try another search or type.' : 'Updates about your account and investments will show here.'}
          />
        ) : (
          days.map((day) => (
            <section key={day.key} aria-labelledby={`day-${day.key}`}>
              <h2
                id={`day-${day.key}`}
                className="border-b border-hairline bg-surface px-5 py-2 text-xs leading-4 tracking-[0.6px] text-muted uppercase"
              >
                {day.label}
              </h2>
              <ul className="divide-y divide-hairline">
                {day.items.map((n) => {
                  const link = linkOf(n);
                  return (
                    <li key={n.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:gap-6">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={n.type === 'investment_renewal' ? 'warning' : 'outline'}>{TYPE_LABEL[n.type] ?? n.type}</Badge>
                          <span className="text-xs leading-4 text-muted tabular-nums">{formatTime(n.createdAt)}</span>
                        </div>
                        <p className="text-sm leading-5 font-semibold break-words text-ink">{n.title}</p>
                        {n.message && <p className="text-sm leading-5 break-words whitespace-pre-line text-secondary">{n.message}</p>}
                      </div>
                      {link &&
                        (link.external ? (
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${linkClass} shrink-0 text-sm leading-5`}
                          >
                            Open link
                          </a>
                        ) : (
                          <Link href={link.href} className={`${linkClass} shrink-0 text-sm leading-5`}>
                            Open
                          </Link>
                        ))}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

        <SimplePagination
          hrefFor={hrefFor}
          page={page}
          totalPages={meta.totalPages}
          total={meta.total}
          noun={['notification', 'notifications']}
        />
      </Card>
    </>
  );
}
