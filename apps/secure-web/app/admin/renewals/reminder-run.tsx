'use client';

import { useState } from 'react';
import { Alert, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { formatDate } from '@/lib/format';
import type { ReminderRunSummary } from '@/lib/requests';
import { submitJson } from '@/lib/submit';

// POST /admin/admin-notification/renewal-reminders/run. The API sends an
// "investment ending" notification to each investor whose term ends one of
// the reminder days from today, once per investment and day, and skips
// investors who turned that notification off. Running it twice on the same
// day sends nothing new (counted as "already sent").

function isSummary(value: unknown): value is ReminderRunSummary {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.today === 'string' &&
    Array.isArray(v.reminderDays) &&
    ['scanned', 'created', 'skippedNotInDays', 'skippedAlreadySent', 'skippedPreferenceOff', 'failed'].every(
      (key) => typeof v[key] === 'number',
    )
  );
}

export function ReminderRunButton() {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ReminderRunSummary | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    const result = await submitJson('/api/admin/admin-notification/renewal-reminders/run', {}, 'POST');
    setPending(false);
    setConfirming(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (!isSummary(result.data)) {
      setError('The reminders ran, but the result could not be read. Check the notifications list.');
      return;
    }
    setSummary(result.data);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-5 text-muted">
        Sends today’s reminders to investors whose term is ending. Investors who were already reminded today aren’t sent
        a second one.
      </p>

      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm leading-5 text-ink">Send renewal reminders now?</span>
          <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="button" onClick={run} disabled={pending} className={primaryButtonClass}>
            {pending ? 'Sending…' : 'Yes, send reminders'}
          </button>
        </div>
      ) : (
        <div>
          <button type="button" onClick={() => setConfirming(true)} className={secondaryButtonClass}>
            Send renewal reminders
          </button>
        </div>
      )}

      {error && (
        <Alert>
          <p>{error}</p>
        </Alert>
      )}

      {summary && (
        <div role="status" className="flex flex-col gap-1 rounded-md border border-hairline bg-surface px-4 py-3 text-sm leading-5 text-ink">
          <p className="font-semibold">
            {summary.created === 0
              ? 'No new reminders were due.'
              : `${summary.created} ${summary.created === 1 ? 'reminder' : 'reminders'} sent.`}
          </p>
          <p className="text-secondary">
            For {formatDate(summary.today)} · {summary.scanned} active{' '}
            {summary.scanned === 1 ? 'investment ends' : 'investments end'} within{' '}
            {summary.reminderDays.length > 0 ? Math.max(...summary.reminderDays) : 0} days ·{' '}
            {summary.skippedAlreadySent} already reminded · {summary.skippedPreferenceOff} turned off by the
            investor · {summary.skippedNotInDays} not due today
          </p>
          {summary.failed > 0 && (
            <p className="text-danger">
              {summary.failed} {summary.failed === 1 ? 'reminder' : 'reminders'} failed to send. Try again later.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
