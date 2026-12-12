'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { investmentPeriodDisbursementError } from '@investment-platform/contracts/investment';
import { Alert, Field, describedBy, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { monthsLabel } from '@/components/dashboard/labels';
import type { DisbursementPeriod } from '@/lib/investor';
import { submitJson } from '@/lib/submit';

// PATCH /admin/investment-renewal-request/:id for a pending request.
// Approve may change the number of months (the API adds them to the term and
// checks the new term still fits the payout cycle); reject needs a reason of
// 5–500 characters that the investor sees. The admin note stays internal.

type Mode = 'idle' | 'approve' | 'reject';

export function RenewalReview({
  id,
  requestedMonths,
  currentMonths,
  disbursementPeriod,
  canApprove = true,
}: {
  id: string;
  requestedMonths: number;
  currentMonths: number;
  disbursementPeriod: DisbursementPeriod;
  // False once the investment is no longer active (the API refuses approval).
  canApprove?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('idle');
  const [months, setMonths] = useState(String(requestedMonths));
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function open(next: Mode) {
    setMode(next);
    setErrors({});
    setSubmitError(null);
  }

  async function send(body: Record<string, string | number>) {
    setPending(true);
    setSubmitError(null);
    const result = await submitJson(`/api/admin/investment-renewal-request/${id}`, body, 'PATCH');
    setPending(false);
    if (result.ok) {
      setMode('idle');
      router.refresh();
      return;
    }
    setErrors(result.fieldErrors);
    setSubmitError(result.message);
  }

  function noteError(): string | null {
    return note.trim().length > 500 ? 'Keep the note under 500 characters' : null;
  }

  function approve() {
    const next: Record<string, string> = {};
    const n = Number(months.trim());
    if (!/^\d+$/.test(months.trim()) || n < 1 || n > 600) {
      next.requestedPeriodMonths = 'Enter a whole number of months';
    } else {
      const periodError = investmentPeriodDisbursementError({
        investmentPeriodMonths: currentMonths + n,
        disbursementPeriod,
      });
      if (periodError) next.requestedPeriodMonths = periodError;
    }
    const nErr = noteError();
    if (nErr) next.adminNote = nErr;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    send({
      status: 'approved',
      ...(n !== requestedMonths && { requestedPeriodMonths: n }),
      ...(note.trim() && { adminNote: note.trim() }),
    });
  }

  function reject() {
    const next: Record<string, string> = {};
    const trimmed = reason.trim();
    if (trimmed.length < 5) next.rejectionReason = 'Give a reason of at least 5 characters';
    else if (trimmed.length > 500) next.rejectionReason = 'Keep the reason under 500 characters';
    const nErr = noteError();
    if (nErr) next.adminNote = nErr;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    send({ status: 'rejected', rejectionReason: trimmed, ...(note.trim() && { adminNote: note.trim() }) });
  }

  const n = Number(months);
  const noteField = (
    <Field id="adminNote" label="Internal note" hint="Staff only; the investor doesn’t see it." error={errors.adminNote} optional>
      <input
        id="adminNote"
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        aria-invalid={!!errors.adminNote}
        aria-describedby={describedBy('adminNote', errors.adminNote, 'hint')}
        className={inputClass}
      />
    </Field>
  );

  const footer = (label: string, busyLabel: string, run: () => void) => (
    <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => open('idle')} disabled={pending} className={secondaryButtonClass}>
        Back
      </button>
      <button type="button" onClick={run} disabled={pending} className={primaryButtonClass}>
        {pending ? busyLabel : label}
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {submitError && (
        <Alert>
          <p>{submitError}</p>
        </Alert>
      )}

      {mode === 'idle' && (
        <div className="flex flex-wrap gap-3">
          {canApprove && (
            <button type="button" onClick={() => open('approve')} className={primaryButtonClass}>
              Approve renewal
            </button>
          )}
          <button type="button" onClick={() => open('reject')} className={secondaryButtonClass}>
            Reject
          </button>
        </div>
      )}

      {mode === 'approve' && (
        <div className="flex flex-col gap-4">
          <Field
            id="requestedPeriodMonths"
            label="Months to add"
            hint={`The investor asked for ${monthsLabel(requestedMonths)}.`}
            error={errors.requestedPeriodMonths}
          >
            <input
              id="requestedPeriodMonths"
              inputMode="numeric"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
              aria-invalid={!!errors.requestedPeriodMonths}
              aria-describedby={describedBy('requestedPeriodMonths', errors.requestedPeriodMonths, 'hint')}
              className={inputClass}
            />
          </Field>
          {Number.isInteger(n) && n > 0 && (
            <p className="-mt-2 text-sm leading-5 text-muted">
              The term becomes {monthsLabel(currentMonths + n)} and the agreement end date moves {monthsLabel(n)} later.
            </p>
          )}
          {noteField}
          {footer('Approve renewal', 'Approving…', approve)}
        </div>
      )}

      {mode === 'reject' && (
        <div className="flex flex-col gap-4">
          <Field id="rejectionReason" label="Reason" hint="The investor sees this." error={errors.rejectionReason}>
            <input
              id="rejectionReason"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={!!errors.rejectionReason}
              aria-describedby={describedBy('rejectionReason', errors.rejectionReason, 'hint')}
              className={inputClass}
            />
          </Field>
          {noteField}
          {footer('Reject renewal', 'Rejecting…', reject)}
        </div>
      )}
    </div>
  );
}
