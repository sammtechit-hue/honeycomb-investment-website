'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { submitJson } from '@/lib/submit';

// DELETE /admin/admin-notification (admins only): removes every staff
// notification created more than 3 months ago. Can't be undone.

function deletedCountOf(value: unknown): number | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = (value as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return null;
  const count = (data as { deletedCount?: unknown }).deletedCount;
  return typeof count === 'number' ? count : null;
}

export function PurgeButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    const result = await submitJson('/api/admin/admin-notification', {}, 'DELETE');
    setPending(false);
    setConfirming(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const count = deletedCountOf(result.data);
    setDone(
      count === null
        ? 'Old notifications removed.'
        : count === 0
          ? 'Nothing older than 3 months.'
          : `${count} ${count === 1 ? 'notification' : 'notifications'} removed.`,
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-sm leading-5 text-ink">Delete notifications older than 3 months?</span>
          <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="button" onClick={run} disabled={pending} className={primaryButtonClass}>
            {pending ? 'Deleting…' : 'Yes, delete'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDone(null);
            setConfirming(true);
          }}
          className={secondaryButtonClass}
        >
          Clear old notifications
        </button>
      )}
      {done && (
        <p role="status" className="text-sm leading-5 text-muted">
          {done}
        </p>
      )}
      {error && (
        <Alert>
          <p>{error}</p>
        </Alert>
      )}
    </div>
  );
}
