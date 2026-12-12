'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, inputClass, primaryButtonClass } from '@/components/dashboard/form';
import { submitJson } from '@/lib/submit';
import { NOTIFICATION_TEMPLATES, type TemplateKey, type TemplateText } from './templates';

// The wording of the investor notifications the API writes from a template.
// An empty template falls back to the API's built-in wording. The API
// replaces the whole set on save, so every template is sent each time.
export function TemplatesForm({
  settingsId,
  saved,
}: {
  settingsId: number;
  saved: Partial<Record<TemplateKey, TemplateText>>;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<TemplateKey, TemplateText>>(() => {
    const out = {} as Record<TemplateKey, TemplateText>;
    for (const t of NOTIFICATION_TEMPLATES) out[t.key] = saved[t.key] ?? { title: '', message: '' };
    return out;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const tooLong = NOTIFICATION_TEMPLATES.find(
    (t) => values[t.key].title.trim().length > 200 || values[t.key].message.trim().length > 1000,
  );

  function change(key: TemplateKey, field: keyof TemplateText, value: string) {
    setDone(false);
    setValues((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  }

  async function save() {
    if (tooLong) return;
    setBusy(true);
    setError(null);
    setDone(false);
    // A template needs a title or a message; an empty one is left out so the
    // API uses its own wording.
    const notificationTemplates: Record<string, { title?: string; message?: string }> = {};
    for (const t of NOTIFICATION_TEMPLATES) {
      const title = values[t.key].title.trim();
      const message = values[t.key].message.trim();
      if (title || message) {
        notificationTemplates[t.key] = { ...(title && { title }), ...(message && { message }) };
      }
    }
    const result = await submitJson(
      `/api/admin/business-settings/${settingsId}`,
      { notificationTemplates },
      'PATCH',
    );
    setBusy(false);
    if (result.ok) {
      setDone(true);
      router.refresh();
      return;
    }
    setError(result.message);
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <Alert>
          <p>{error}</p>
        </Alert>
      )}
      {done && (
        <p role="status" className="rounded-md bg-success-soft p-3 text-sm leading-5 text-success">
          Wording saved. New notifications use it from now on.
        </p>
      )}

      {NOTIFICATION_TEMPLATES.map((t) => (
        <fieldset key={t.key} className="flex flex-col gap-3 border-t border-hairline pt-5 first:border-t-0 first:pt-0">
          <legend className="flex flex-col gap-0.5 pb-3">
            <span className="text-sm leading-5 font-semibold text-ink">{t.label}</span>
            <span className="text-xs leading-4 text-muted">
              {t.when} Placeholders: {t.placeholders.map((p) => `{${p}}`).join(', ')}.
            </span>
          </legend>
          <label htmlFor={`${t.key}-title`} className="text-sm leading-5 text-ink">
            Title
          </label>
          <input
            id={`${t.key}-title`}
            value={values[t.key].title}
            onChange={(e) => change(t.key, 'title', e.target.value)}
            placeholder={t.example.title}
            maxLength={200}
            className={inputClass}
          />
          <label htmlFor={`${t.key}-message`} className="text-sm leading-5 text-ink">
            Message
          </label>
          <textarea
            id={`${t.key}-message`}
            value={values[t.key].message}
            onChange={(e) => change(t.key, 'message', e.target.value)}
            placeholder={t.example.message}
            maxLength={1000}
            rows={3}
            className={`${inputClass} h-auto py-2`}
          />
        </fieldset>
      ))}

      {tooLong && (
        <Alert>
          <p>{tooLong.label}: the title can be up to 200 characters and the message up to 1,000.</p>
        </Alert>
      )}

      <div className="flex justify-end border-t border-hairline pt-6">
        <button type="button" onClick={save} disabled={busy || !!tooLong} className={primaryButtonClass}>
          {busy ? 'Saving…' : 'Save wording'}
        </button>
      </div>
    </div>
  );
}
