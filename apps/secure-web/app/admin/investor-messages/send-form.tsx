'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Field, describedBy, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { clientFetch } from '@/lib/client-api';
import { submitJson } from '@/lib/submit';

// POST /admin/investor-notification: the same message in each chosen
// investor's notification feed. Limits are the API's
// (adminSendInvestorNotificationInputSchema): 1–100 investors, title up to
// 150 characters, message up to 500, link a "/" path or a full URL.

const MAX_RECIPIENTS = 100;

export type Recipient = { id: string; fullname: string; email: string };

function isFoundList(value: unknown): value is { data: { id: string; fullname: string; user: { email: string } }[] } {
  if (typeof value !== 'object' || value === null || !Array.isArray((value as { data?: unknown }).data)) return false;
  return (value as { data: unknown[] }).data.every((row) => {
    if (typeof row !== 'object' || row === null) return false;
    const r = row as Record<string, unknown>;
    const user = r.user as Record<string, unknown> | undefined;
    return typeof r.id === 'string' && typeof r.fullname === 'string' && typeof user?.email === 'string';
  });
}

// Portal paths investors can open, or a full web address.
function linkError(value: string): string | null {
  if (!value) return null;
  if (value.length > 500) return 'Keep the link under 500 characters';
  if (value.startsWith('/')) {
    return value === '/dashboard' || value.startsWith('/dashboard/')
      ? null
      : 'Investors can only open portal pages, which start with /dashboard';
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? null : 'Enter a web address starting with https://';
  } catch {
    return 'Enter a portal path such as /dashboard/investments, or a full web address';
  }
}

export function SendForm({ initial }: { initial: Recipient[] }) {
  const router = useRouter();
  const [recipients, setRecipients] = useState<Recipient[]>(initial);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Recipient[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const latest = useRef(0);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function lookup(term: string, ticket: number) {
    setSearching(true);
    try {
      const params = new URLSearchParams({ search: term.slice(0, 150), limit: '8', page: '1' });
      const res = await clientFetch(`/api/admin/investor?${params}`);
      const body: unknown = await res.json().catch(() => null);
      if (ticket !== latest.current) return;
      if (!res.ok || !isFoundList(body)) {
        setSearchError('Couldn’t search investors. Try again.');
        setFound([]);
      } else {
        setSearchError(null);
        setFound(body.data.map((r) => ({ id: r.id, fullname: r.fullname, email: r.user.email })));
      }
    } catch {
      if (ticket === latest.current) setSearchError('Couldn’t search investors. Check your connection.');
    } finally {
      if (ticket === latest.current) setSearching(false);
    }
  }

  // Look investors up as staff type (name, email or mobile), after a pause.
  function onSearch(value: string) {
    setSearch(value);
    if (timer.current) clearTimeout(timer.current);
    const ticket = ++latest.current;
    const term = value.trim();
    if (term.length < 2) {
      setFound([]);
      setSearchError(null);
      setSearching(false);
      return;
    }
    timer.current = setTimeout(() => lookup(term, ticket), 300);
  }

  const chosen = new Set(recipients.map((r) => r.id));
  const full = recipients.length >= MAX_RECIPIENTS;

  function add(r: Recipient) {
    if (chosen.has(r.id) || full) return;
    setRecipients((list) => [...list, { id: r.id, fullname: r.fullname, email: r.email }]);
    setErrors((e) => ({ ...e, investorIds: '' }));
  }

  function remove(id: string) {
    setRecipients((list) => list.filter((r) => r.id !== id));
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (recipients.length === 0) next.investorIds = 'Choose at least one investor';
    if (recipients.length > MAX_RECIPIENTS) next.investorIds = `Send to at most ${MAX_RECIPIENTS} investors at a time`;
    const t = title.trim();
    if (!t) next.title = 'Enter a title';
    else if (t.length > 150) next.title = 'Keep the title under 150 characters';
    if (message.trim().length > 500) next.message = 'Keep the message under 500 characters';
    const lErr = linkError(link.trim());
    if (lErr) next.clickLink = lErr;
    setErrors(next);
    return Object.values(next).every((v) => !v);
  }

  async function send() {
    setPending(true);
    setSubmitError(null);
    const result = await submitJson(
      '/api/admin/investor-notification',
      {
        investorIds: recipients.map((r) => r.id),
        title: title.trim(),
        ...(message.trim() && { message: message.trim() }),
        ...(link.trim() && { clickLink: link.trim() }),
      },
      'POST',
    );
    setPending(false);
    setConfirming(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setSubmitError(result.message);
      return;
    }
    const count = recipients.length;
    setSent(`Sent to ${count} ${count === 1 ? 'investor' : 'investors'}.`);
    setRecipients([]);
    setTitle('');
    setMessage('');
    setLink('');
    router.refresh();
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (confirming) send();
        else if (validate()) {
          setSent(null);
          setConfirming(true);
        }
      }}
      className="flex flex-col gap-5"
    >
      {submitError && (
        <Alert>
          <p>{submitError}</p>
        </Alert>
      )}
      {sent && (
        <p role="status" className="rounded-md border border-success/30 bg-success-soft px-4 py-3 text-sm leading-5 text-success">
          {sent}
        </p>
      )}

      <Field
        id="recipient-search"
        label="Investors"
        meta={`${recipients.length} of ${MAX_RECIPIENTS}`}
        hint="Search by name, email or mobile, then add each investor."
        error={errors.investorIds || undefined}
      >
        <input
          id="recipient-search"
          type="search"
          value={search}
          maxLength={150}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Start typing a name…"
          autoComplete="off"
          aria-invalid={!!errors.investorIds}
          aria-describedby={describedBy('recipient-search', errors.investorIds || undefined, 'hint')}
          className={inputClass}
        />
      </Field>

      {(searching || searchError || found.length > 0 || search.trim().length >= 2) && (
        <div className="-mt-3 rounded-md border border-hairline" aria-live="polite">
          {searching ? (
            <p className="px-4 py-3 text-sm leading-5 text-muted">Searching…</p>
          ) : searchError ? (
            <p className="px-4 py-3 text-sm leading-5 text-danger">{searchError}</p>
          ) : found.length === 0 ? (
            <p className="px-4 py-3 text-sm leading-5 text-muted">No investor matches “{search.trim()}”.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {found.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0 text-sm leading-5 text-ink">
                    {r.fullname}
                    <span className="block truncate text-xs leading-4 text-muted">{r.email}</span>
                  </span>
                  {chosen.has(r.id) ? (
                    <span className="text-xs leading-4 text-muted">Added</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => add(r)}
                      disabled={full}
                      className="text-sm leading-5 text-ink underline decoration-rule underline-offset-2 hover:decoration-black disabled:opacity-60"
                    >
                      Add
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {recipients.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen investors">
          {recipients.map((r) => (
            <li key={r.id} className="flex items-center gap-1 rounded-full border border-hairline bg-surface py-1 pr-1 pl-3 text-sm leading-5 text-ink">
              {r.fullname}
              <button
                type="button"
                onClick={() => remove(r.id)}
                aria-label={`Remove ${r.fullname}`}
                className="flex size-6 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <Field id="title" label="Title" meta={`${title.trim().length}/150`} error={errors.title}>
        <input
          id="title"
          value={title}
          maxLength={150}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={!!errors.title}
          aria-describedby={describedBy('title', errors.title)}
          className={inputClass}
        />
      </Field>

      <Field id="message" label="Message" meta={`${message.trim().length}/500`} error={errors.message} optional>
        <textarea
          id="message"
          rows={4}
          value={message}
          maxLength={500}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={!!errors.message}
          aria-describedby={describedBy('message', errors.message)}
          className={`${inputClass} h-auto py-2`}
        />
      </Field>

      <Field
        id="clickLink"
        label="Link"
        hint="A portal page such as /dashboard/investments, or a full web address."
        error={errors.clickLink}
        optional
      >
        <input
          id="clickLink"
          value={link}
          maxLength={500}
          onChange={(e) => setLink(e.target.value)}
          aria-invalid={!!errors.clickLink}
          aria-describedby={describedBy('clickLink', errors.clickLink, 'hint')}
          className={inputClass}
        />
      </Field>

      <div className="flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row sm:items-center sm:justify-end">
        {confirming ? (
          <>
            <p className="text-sm leading-5 text-ink sm:mr-auto">
              Send this to {recipients.length} {recipients.length === 1 ? 'investor' : 'investors'}? It can’t be taken back.
            </p>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={secondaryButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={pending} className={primaryButtonClass}>
              {pending ? 'Sending…' : 'Yes, send'}
            </button>
          </>
        ) : (
          <button type="submit" className={primaryButtonClass}>
            Send notification
          </button>
        )}
      </div>
    </form>
  );
}
