'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Field, describedBy, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { formatTaka } from '@/lib/format';
import type { WithdrawalStatus } from '@/lib/investor';
import { submitJson } from '@/lib/submit';

// Staff moves for one withdrawal request (PATCH /admin/withdrawal-request/:id).
// The API's transition map decides what is allowed; this only offers the
// moves that map lists for the current status:
//   pending       → notice_period (approve) | rejected | cancelled
//   notice_period → ready | cancelled
//   ready         → paid | cancelled
// A changed notice period needs a reason (the API refuses it otherwise).

type Mode = 'idle' | 'approve' | 'reject' | 'cancel' | 'notice' | 'ready' | 'paid';

type Body = {
  status?: WithdrawalStatus;
  noticePeriodDays?: number;
  overrideReason?: string;
  cancelReason?: string;
  disbursementDate?: string;
};

const REASON_MAX = 500;

function parseDays(value: string): number | null {
  const n = Number(value.trim());
  return value.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 3650 ? n : null;
}

export function WithdrawalActions({
  id,
  status,
  noticePeriodDays,
  standardNoticeDays,
  requestedAmount,
  payoutDisbursed,
}: {
  id: string;
  status: WithdrawalStatus;
  noticePeriodDays: number;
  // What the API's notice rule gives for this amount.
  standardNoticeDays: number;
  requestedAmount: string;
  // The payout item's state once the request is ready; null before that.
  payoutDisbursed: boolean | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('idle');
  const [days, setDays] = useState(String(noticePeriodDays));
  const [overrideReason, setOverrideReason] = useState('');
  const [reason, setReason] = useState('');
  const [payoutDate, setPayoutDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function open(next: Mode) {
    setMode(next);
    setErrors({});
    setSubmitError(null);
    setDays(String(noticePeriodDays));
    setOverrideReason('');
    setReason('');
    setPayoutDate('');
  }

  async function send(body: Body) {
    setPending(true);
    setSubmitError(null);
    const result = await submitJson(`/api/admin/withdrawal-request/${id}`, body, 'PATCH');
    setPending(false);
    if (result.ok) {
      setMode('idle');
      router.refresh();
      return;
    }
    setErrors(result.fieldErrors);
    setSubmitError(result.message);
  }

  // The notice fields, shared by "approve" and "change notice period".
  // Returns the fields to send, or null when they don't validate.
  function noticeFields(): Pick<Body, 'noticePeriodDays' | 'overrideReason'> | null {
    const parsed = parseDays(days);
    const next: Record<string, string> = {};
    if (parsed === null) next.noticePeriodDays = 'Enter a whole number of days';
    const changed = parsed !== null && parsed !== noticePeriodDays;
    const trimmed = overrideReason.trim();
    if (changed && !trimmed) next.overrideReason = 'Say why the notice period is changing';
    if (trimmed.length > REASON_MAX) next.overrideReason = `Keep the reason under ${REASON_MAX} characters`;
    setErrors(next);
    if (Object.keys(next).length > 0 || parsed === null) return null;
    return changed ? { noticePeriodDays: parsed, overrideReason: trimmed } : {};
  }

  function approve() {
    const fields = noticeFields();
    if (fields) send({ status: 'notice_period', ...fields });
  }

  function changeNotice() {
    const fields = noticeFields();
    if (!fields) return;
    if (fields.noticePeriodDays === undefined) {
      setErrors({ noticePeriodDays: `The notice period is already ${noticePeriodDays} days` });
      return;
    }
    send(fields);
  }

  function close(nextStatus: 'rejected' | 'cancelled') {
    const trimmed = reason.trim();
    if (trimmed.length > REASON_MAX) {
      setErrors({ cancelReason: `Keep the reason under ${REASON_MAX} characters` });
      return;
    }
    send({ status: nextStatus, ...(trimmed && { cancelReason: trimmed }) });
  }

  function markReady() {
    send({ status: 'ready', ...(payoutDate && { disbursementDate: payoutDate }) });
  }

  const buttons = (
    <div className="flex flex-wrap gap-3">
      {status === 'pending' && (
        <>
          <button type="button" onClick={() => open('approve')} className={primaryButtonClass}>
            Approve and start notice
          </button>
          <button type="button" onClick={() => open('reject')} className={secondaryButtonClass}>
            Reject
          </button>
        </>
      )}
      {status === 'notice_period' && (
        <button type="button" onClick={() => open('ready')} className={primaryButtonClass}>
          Mark ready for payout
        </button>
      )}
      {status === 'ready' && (
        <button type="button" onClick={() => open('paid')} className={primaryButtonClass}>
          Mark paid
        </button>
      )}
      {(status === 'pending' || status === 'notice_period') && (
        <button type="button" onClick={() => open('notice')} className={secondaryButtonClass}>
          Change notice period
        </button>
      )}
      <button type="button" onClick={() => open('cancel')} className={secondaryButtonClass}>
        Cancel request
      </button>
    </div>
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

  const noticeInputs = (
    <>
      <Field
        id="noticePeriodDays"
        label="Notice period (days)"
        hint={`Counted from the request date. The standard notice for ${formatTaka(requestedAmount)} is ${standardNoticeDays} days.`}
        error={errors.noticePeriodDays}
      >
        <input
          id="noticePeriodDays"
          inputMode="numeric"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          aria-invalid={!!errors.noticePeriodDays}
          aria-describedby={describedBy('noticePeriodDays', errors.noticePeriodDays, 'hint')}
          className={inputClass}
        />
      </Field>
      <Field
        id="overrideReason"
        label="Reason for the change"
        hint="Needed only if you change the number of days."
        error={errors.overrideReason}
        optional
      >
        <input
          id="overrideReason"
          value={overrideReason}
          maxLength={REASON_MAX}
          onChange={(e) => setOverrideReason(e.target.value)}
          aria-invalid={!!errors.overrideReason}
          aria-describedby={describedBy('overrideReason', errors.overrideReason, 'hint')}
          className={inputClass}
        />
      </Field>
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      {submitError && (
        <Alert>
          <p>{submitError}</p>
        </Alert>
      )}

      {mode === 'idle' && buttons}

      {mode === 'approve' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-5 text-ink">
            The investor is told the request was accepted and when the notice period ends.
          </p>
          {noticeInputs}
          {footer('Approve', 'Approving…', approve)}
        </div>
      )}

      {mode === 'notice' && (
        <div className="flex flex-col gap-4">
          {noticeInputs}
          {footer('Save notice period', 'Saving…', changeNotice)}
        </div>
      )}

      {(mode === 'reject' || mode === 'cancel') && (
        <div className="flex flex-col gap-4">
          <Field id="cancelReason" label="Reason" hint="The investor sees this." error={errors.cancelReason} optional>
            <input
              id="cancelReason"
              value={reason}
              maxLength={REASON_MAX}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={!!errors.cancelReason}
              aria-describedby={describedBy('cancelReason', errors.cancelReason, 'hint')}
              className={inputClass}
            />
          </Field>
          {mode === 'reject'
            ? footer('Reject request', 'Rejecting…', () => close('rejected'))
            : footer('Cancel request', 'Cancelling…', () => close('cancelled'))}
        </div>
      )}

      {mode === 'ready' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-5 text-ink">
            This adds a payout item for {formatTaka(requestedAmount)} plus profit for the notice period, to be paid in
            the next bank batch. It needs the investment to be active, an active bank account on file and, for Islamic
            profit sharing, the published rate for the month the notice ends.
          </p>
          <Field id="disbursementDate" label="Planned payout date" optional error={errors.disbursementDate}>
            <input
              id="disbursementDate"
              type="date"
              value={payoutDate}
              onChange={(e) => setPayoutDate(e.target.value)}
              aria-invalid={!!errors.disbursementDate}
              aria-describedby={describedBy('disbursementDate', errors.disbursementDate)}
              className={inputClass}
            />
          </Field>
          {footer('Mark ready', 'Saving…', markReady)}
        </div>
      )}

      {mode === 'paid' && (
        <div className="flex flex-col gap-4">
          {payoutDisbursed === false && (
            <Alert>
              <p>The payout item hasn’t been marked as paid out in a bank batch yet. Check the money has left first.</p>
            </Alert>
          )}
          <p className="text-sm leading-5 text-ink">
            {formatTaka(requestedAmount)} comes off the investment. If nothing is left, the investment is closed. This
            can’t be undone.
          </p>
          {footer('Yes, mark paid', 'Saving…', () => send({ status: 'paid' }))}
        </div>
      )}
    </div>
  );
}
