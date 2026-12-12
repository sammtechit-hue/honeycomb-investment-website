'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { investmentPeriodDisbursementError } from '@investment-platform/contracts/investment';
import { useConfirmStep } from '@/components/dashboard/confirm-step';
import { Alert, Field, FormActions, describedBy, inputClass } from '@/components/dashboard/form';
import { monthsLabel } from '@/components/dashboard/labels';
import { toLatinDigits } from '@/lib/amount-words';
import { formatTaka } from '@/lib/format';
import type { DisbursementPeriod } from '@/lib/investor';
import { withdrawalNoticeDays } from '@/lib/withdrawal-rules';
import { submitJson } from '@/lib/submit';

const parseTaka = (value: string) => Number(toLatinDigits(value).replace(/[,\s]/g, ''));

// POST /withdrawal-request. The API checks the amount against what's still
// invested and allows one open request per investment; the notice period
// comes from the amount (see withdrawalNoticeDays).
export function WithdrawForm({ investmentId, available }: { investmentId: string; available: number }) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const schema = z.object({
    amount: z
      .string()
      .trim()
      .min(1, 'Enter an amount')
      .superRefine((value, ctx) => {
        const amount = parseTaka(value);
        if (!Number.isFinite(amount) || amount <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(amount))) {
          ctx.addIssue({ code: 'custom', message: 'Enter an amount in taka, up to 2 decimals' });
        } else if (amount > available) {
          ctx.addIssue({ code: 'custom', message: `You can withdraw up to ${formatTaka(available)}` });
        }
      }),
  });
  type Values = z.infer<typeof schema>;
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { amount: '' } });
  const typed = parseTaka(useWatch({ control, name: 'amount' }) ?? '');
  const valid = Number.isFinite(typed) && typed > 0 && typed <= available;

  const { submit, confirm } = useConfirmStep<Values>(
    valid
      ? `Request ${formatTaka(typed)}? It's paid after a ${withdrawalNoticeDays(typed)}-day notice period.`
      : 'Request this withdrawal?',
    async (values) => {
      setSubmitError(null);
      const result = await submitJson('/api/withdrawal-request', {
        investmentId,
        requestedAmount: parseTaka(values.amount),
      });
      if (result.ok) {
        router.refresh();
        return;
      }
      if (result.fieldErrors.requestedAmount) setError('amount', { message: result.fieldErrors.requestedAmount });
      setSubmitError(result.message);
    },
  );

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-5">
      {submitError && (
        <Alert>
          <p>{submitError}</p>
        </Alert>
      )}
      <Field
        id="amount"
        label="Amount to withdraw (৳)"
        meta={`Up to ${formatTaka(available)}`}
        error={errors.amount?.message}
      >
        <input
          id="amount"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!!errors.amount}
          aria-describedby={describedBy('amount', errors.amount?.message)}
          {...register('amount')}
          className={`${inputClass} tabular-nums`}
        />
      </Field>
      <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-5">
        <button
          type="button"
          onClick={() => setValue('amount', String(available), { shouldValidate: true })}
          className="text-ink underline decoration-rule underline-offset-2 hover:decoration-black"
        >
          Withdraw everything
        </button>
        <span className="text-muted">
          {valid
            ? `Notice period: ${withdrawalNoticeDays(typed)} days. Profit keeps counting until it ends.`
            : 'Up to ৳ 2,00,000 has a 40-day notice; larger amounts have longer notice.'}
        </span>
      </div>
      <FormActions busy={isSubmitting} label="Request withdrawal" busyLabel="Requesting…" confirm={confirm} />
    </form>
  );
}

const MONTHS_PER_PAYOUT: Record<DisbursementPeriod, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  yearly: 12,
};

// POST /investment-renewal-request: extra months on top of the current term.
// The months must fit the payout schedule (a multiple of 3 for quarterly…),
// the same rule the API checks.
export function RenewForm({
  investmentId,
  disbursementPeriod,
  currentMonths,
}: {
  investmentId: string;
  disbursementPeriod: DisbursementPeriod;
  currentMonths: number;
}) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const step = MONTHS_PER_PAYOUT[disbursementPeriod];
  const schema = z.object({
    months: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 600, 'Enter a whole number of months')
      .superRefine((v, ctx) => {
        if (!/^\d+$/.test(v)) return;
        const message = investmentPeriodDisbursementError({
          investmentPeriodMonths: Number(v),
          disbursementPeriod,
        });
        if (message) ctx.addIssue({ code: 'custom', message });
      }),
  });
  type Values = z.infer<typeof schema>;
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { months: String(currentMonths || step) } });
  const months = Number(useWatch({ control, name: 'months' }));

  async function onSubmit(values: Values) {
    setSubmitError(null);
    const result = await submitJson('/api/investment-renewal-request', {
      investmentId,
      requestedPeriodMonths: Number(values.months),
    });
    if (result.ok) {
      router.refresh();
      return;
    }
    if (result.fieldErrors.requestedPeriodMonths) {
      setError('months', { message: result.fieldErrors.requestedPeriodMonths });
    }
    setSubmitError(result.message);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      {submitError && (
        <Alert>
          <p>{submitError}</p>
        </Alert>
      )}
      <Field
        id="months"
        label="Extend by (months)"
        hint={step > 1 ? `A multiple of ${step}, to match your payout schedule.` : undefined}
        error={errors.months?.message}
      >
        <input
          id="months"
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={!!errors.months}
          aria-describedby={describedBy('months', errors.months?.message, step > 1 ? 'hint' : undefined)}
          {...register('months')}
          className={`${inputClass} tabular-nums sm:max-w-[200px]`}
        />
      </Field>
      {Number.isInteger(months) && months > 0 && (
        <p className="-mt-2 text-sm leading-5 text-muted">
          If approved, your term becomes {monthsLabel(currentMonths + months)} and the agreement end date moves{' '}
          {monthsLabel(months)} later.
        </p>
      )}
      <FormActions busy={isSubmitting} label="Request renewal" busyLabel="Requesting…" />
    </form>
  );
}
