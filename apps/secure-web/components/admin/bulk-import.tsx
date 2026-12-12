'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { ZodType } from 'zod';
import { Alert, primaryButtonClass, secondaryButtonClass } from '@/components/dashboard/form';
import { Badge, Table, td, th } from '@/components/dashboard/ui';
import { GENERIC_ERROR, NETWORK_ERROR, RATE_LIMIT_ERROR } from '@/lib/api-error';
import { SessionExpiredError, clientFetch } from '@/lib/client-api';
import { csvCell, parseCsv } from '@/lib/csv';

// Shared screen for the all-or-nothing bulk endpoints
// (POST /admin/investor/bulk, POST /admin/investment/bulk):
// 1. Staff pick a CSV whose header row names the API's fields.
// 2. Each data line becomes one row, rowNumber = its line in the file, so
//    errors point at the spreadsheet row. Empty cells are left out.
// 3. Rows are checked with the API's own zod schema before sending.
// 4. The API creates every row or none; its per-row results are shown.

export type ImportColumn = {
  key: string;
  required: boolean;
  // Yes/no columns: true/false, yes/no or 1/0 become booleans.
  boolean?: boolean;
  hint: string;
};

type RowValue = string | boolean | number;
type Row = Record<string, RowValue> & { rowNumber: number };

type RowIssue = { rowNumber: number | null; field: string | null; message: string };

type RowResult = {
  rowNumber: number;
  status: 'created' | 'skipped' | 'failed';
  id: string | null;
  errors: { field: string | null; message: string }[];
};

type Outcome =
  | { kind: 'created'; total: number; results: RowResult[] }
  | { kind: 'rejected'; message: string; results: RowResult[] };

const TRUE = new Set(['true', 'yes', 'y', '1']);
const FALSE = new Set(['false', 'no', 'n', '0']);

function readResults(value: unknown, idKey: string): RowResult[] | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = (value as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return null;
  const results = (data as { results?: unknown }).results;
  if (!Array.isArray(results)) return null;
  const out: RowResult[] = [];
  for (const r of results) {
    if (typeof r !== 'object' || r === null) return null;
    const row = r as Record<string, unknown>;
    if (typeof row.rowNumber !== 'number' || typeof row.status !== 'string') return null;
    const status = row.status === 'created' || row.status === 'skipped' ? row.status : 'failed';
    const errors = Array.isArray(row.errors)
      ? row.errors.flatMap((e) => {
          if (typeof e !== 'object' || e === null) return [];
          const issue = e as Record<string, unknown>;
          return typeof issue.message === 'string'
            ? [{ field: typeof issue.field === 'string' ? issue.field : null, message: issue.message }]
            : [];
        })
      : [];
    out.push({ rowNumber: row.rowNumber, status, id: typeof row[idKey] === 'string' ? (row[idKey] as string) : null, errors });
  }
  return out;
}

// A 400 from the API's zod pipe: paths are ['rows', 1-based position, field].
function readValidation(value: unknown, rows: Row[]): RowIssue[] | null {
  if (typeof value !== 'object' || value === null) return null;
  const errors = (value as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) return null;
  return errors.flatMap((e) => {
    if (typeof e !== 'object' || e === null) return [];
    const issue = e as { path?: unknown; message?: unknown };
    if (typeof issue.message !== 'string') return [];
    const path = Array.isArray(issue.path) ? issue.path : [];
    const position = path[0] === 'rows' && typeof path[1] === 'number' ? path[1] : null;
    return [
      {
        rowNumber: position !== null ? (rows[position - 1]?.rowNumber ?? null) : null,
        field: typeof path[2] === 'string' ? path[2] : null,
        message: issue.message,
      },
    ];
  });
}

export function BulkImport({
  endpoint,
  columns,
  schema,
  maxRows,
  templateName,
  noun,
  idKey,
  hrefFor,
}: {
  endpoint: string;
  columns: ImportColumn[];
  // The API's request schema ({ rows: [...] }), for checking before sending.
  schema: ZodType;
  maxRows: number;
  templateName: string;
  noun: [string, string];
  // The id field on each created result (investorId, investmentId).
  idKey: string;
  hrefFor: (id: string) => string;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [issues, setIssues] = useState<RowIssue[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  const plural = (n: number) => `${n} ${n === 1 ? noun[0] : noun[1]}`;

  function reset() {
    setRows([]);
    setIssues([]);
    setOutcome(null);
    setSendError(null);
    setConfirming(false);
  }

  function downloadTemplate() {
    const csv = `${columns.map((c) => csvCell(c.key)).join(',')}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = templateName;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(file: File | undefined) {
    reset();
    setFileError(null);
    setFileName(file?.name ?? null);
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFileError('The file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    const { records, error } = parseCsv(await file.text());
    if (error) {
      setFileError(error);
      return;
    }
    const [header, ...data] = records;
    if (!header) {
      setFileError('The file is empty.');
      return;
    }
    const keys = header.cells.map((c) => c.trim());
    const known = new Set(columns.map((c) => c.key));
    const unknown = keys.filter((k) => k && !known.has(k));
    const missing = columns.filter((c) => c.required && !keys.includes(c.key)).map((c) => c.key);
    const repeated = keys.filter((k, i) => k && keys.indexOf(k) !== i);
    const headerProblems = [
      unknown.length > 0 && `Unknown columns: ${unknown.join(', ')}.`,
      missing.length > 0 && `Missing columns: ${missing.join(', ')}.`,
      repeated.length > 0 && `Repeated columns: ${[...new Set(repeated)].join(', ')}.`,
    ].filter(Boolean);
    if (headerProblems.length > 0) {
      setFileError(`${headerProblems.join(' ')} Use the template’s header row.`);
      return;
    }
    if (data.length === 0) {
      setFileError('The file has a header row but no data rows.');
      return;
    }
    if (data.length > maxRows) {
      setFileError(`The file has ${data.length} rows; one import takes at most ${maxRows}. Split it into smaller files.`);
      return;
    }

    const booleans = new Set(columns.filter((c) => c.boolean).map((c) => c.key));
    const parsed: Row[] = data.map((record) => {
      const row: Row = { rowNumber: record.line };
      keys.forEach((key, i) => {
        const raw = (record.cells[i] ?? '').trim();
        if (!key || raw === '') return;
        if (booleans.has(key)) {
          const lower = raw.toLowerCase();
          row[key] = TRUE.has(lower) ? true : FALSE.has(lower) ? false : raw;
        } else {
          row[key] = raw;
        }
      });
      return row;
    });
    setRows(parsed);

    const check = schema.safeParse({ rows: parsed });
    setIssues(
      check.success
        ? []
        : check.error.issues.map((issue) => {
            const [first, index, field] = issue.path;
            return {
              rowNumber: first === 'rows' && typeof index === 'number' ? (parsed[index]?.rowNumber ?? null) : null,
              field: typeof field === 'string' ? field : null,
              message: issue.message,
            };
          }),
    );
  }

  async function send() {
    // A double click lands before `pending` re-renders the button disabled.
    if (sending.current) return;
    sending.current = true;
    try {
      await post();
    } finally {
      sending.current = false;
    }
  }

  async function post() {
    setPending(true);
    setSendError(null);
    let res: Response;
    try {
      res = await clientFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
    } catch (error) {
      setPending(false);
      setConfirming(false);
      setSendError(error instanceof SessionExpiredError ? error.message : NETWORK_ERROR);
      return;
    }
    const body: unknown = await res.json().catch(() => null);
    setPending(false);
    setConfirming(false);

    const results = readResults(body, idKey);
    if (res.ok && results) {
      setOutcome({ kind: 'created', total: results.length, results });
      return;
    }
    if (res.status === 422 && results) {
      const message = typeof (body as { message?: unknown }).message === 'string' ? (body as { message: string }).message : '';
      setOutcome({ kind: 'rejected', message, results });
      return;
    }
    if (res.status === 400) {
      const validation = readValidation(body, rows);
      if (validation && validation.length > 0) {
        setIssues(validation);
        return;
      }
    }
    const message = typeof (body as { message?: unknown } | null)?.message === 'string' ? (body as { message: string }).message : null;
    setSendError(
      res.status === 429
        ? RATE_LIMIT_ERROR
        : res.status === 503 && message
          ? // The API turns the import off when it isn't configured; say so.
            `${message}. Nothing has been imported.`
          : res.status >= 500 || !message
          ? GENERIC_ERROR
          : res.ok
            ? 'The import finished, but its result could not be read. Check the list before importing again.'
            : message,
    );
  }

  const failedResults = outcome?.results.filter((r) => r.status === 'failed') ?? [];

  return (
    <div className="flex flex-col gap-6">
      <details className="rounded-md border border-hairline">
        <summary className="cursor-pointer px-4 py-3 text-sm leading-5 font-semibold text-ink">Columns</summary>
        <div className="border-t border-hairline">
          <Table
            minWidth={560}
            head={
              <tr>
                <th className={th}>Column</th>
                <th className={th}>What to enter</th>
              </tr>
            }
          >
            {columns.map((c) => (
              <tr key={c.key}>
                <td className={`${td} font-mono text-xs whitespace-nowrap`}>
                  {c.key}
                  {c.required && <span className="ml-2 font-sans text-danger">required</span>}
                </td>
                <td className={`${td} text-sm`}>{c.hint}</td>
              </tr>
            ))}
          </Table>
        </div>
      </details>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="button" onClick={downloadTemplate} className={secondaryButtonClass}>
          Download template
        </button>
        <label className={`${secondaryButtonClass} cursor-pointer`}>
          {fileName ? 'Choose another file' : 'Choose CSV file'}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {fileName && <span className="text-sm leading-5 text-muted break-all">{fileName}</span>}
      </div>

      {fileError && (
        <Alert>
          <p>{fileError}</p>
        </Alert>
      )}

      {issues.length > 0 && (
        <div className="flex flex-col gap-3">
          <Alert>
            <p>
              Fix {issues.length === 1 ? 'this problem' : `these ${issues.length} problems`} in the file and choose it again.
              Nothing has been imported.
            </p>
          </Alert>
          <IssueTable issues={issues} />
        </div>
      )}

      {rows.length > 0 && issues.length === 0 && !outcome && (
        <div className="flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row sm:items-center sm:justify-end">
          <p className="text-sm leading-5 text-ink sm:mr-auto">
            {confirming
              ? `Create ${plural(rows.length)}? If any row fails, none are created.`
              : `${plural(rows.length)} ready to import.`}
          </p>
          {confirming && (
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={secondaryButtonClass}>
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => (confirming ? send() : setConfirming(true))}
            disabled={pending}
            className={primaryButtonClass}
          >
            {pending ? 'Importing…' : confirming ? 'Yes, import' : `Import ${plural(rows.length)}`}
          </button>
        </div>
      )}

      {sendError && (
        <Alert>
          <p>{sendError}</p>
        </Alert>
      )}

      {outcome?.kind === 'created' && (
        <div className="flex flex-col gap-3">
          <p role="status" className="rounded-md border border-success/30 bg-success-soft px-4 py-3 text-sm leading-5 text-success">
            {plural(outcome.total)} created.
          </p>
          <ul className="divide-y divide-hairline rounded-md border border-hairline">
            {outcome.results.map((r) => (
              <li key={r.rowNumber} className="flex items-center justify-between gap-3 px-4 py-2 text-sm leading-5">
                <span className="text-muted">Row {r.rowNumber}</span>
                {r.id ? (
                  <Link href={hrefFor(r.id)} className="underline decoration-rule underline-offset-2 hover:decoration-black">
                    Open
                  </Link>
                ) : (
                  <Badge tone="success">Created</Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {outcome?.kind === 'rejected' && (
        <div className="flex flex-col gap-3">
          <Alert>
            <p>
              {outcome.message || 'The import was rejected.'} {failedResults.length > 0 && `${plural(failedResults.length)} failed;`}{' '}
              fix them and import the whole file again.
            </p>
          </Alert>
          <IssueTable
            issues={failedResults.flatMap((r) =>
              r.errors.length > 0
                ? r.errors.map((e) => ({ rowNumber: r.rowNumber, field: e.field, message: e.message }))
                : [{ rowNumber: r.rowNumber, field: null, message: 'This row failed.' }],
            )}
          />
        </div>
      )}
    </div>
  );
}

// The schemas' built-in zod messages are written for developers; reword the
// common ones. Custom messages from the schemas pass through unchanged.
function readable(message: string): string {
  const choices = /^Invalid enum value\. Expected (.+), received '(.*)'$/.exec(message);
  if (choices) {
    const options = choices[1].split(' | ').map((o) => o.replace(/^'|'$/g, ''));
    return `“${choices[2]}” isn’t allowed. Use one of: ${options.join(', ')}.`;
  }
  if (/^Expected number, received (nan|string)$/.test(message)) return 'Enter a number.';
  if (/^Expected boolean, received /.test(message)) return 'Enter true or false (yes/no and 1/0 also work).';
  if (message === 'Required') return 'This column can’t be empty.';
  return message;
}

function IssueTable({ issues }: { issues: RowIssue[] }) {
  return (
    <div className="rounded-md border border-hairline">
      <Table
        minWidth={560}
        head={
          <tr>
            <th className={th}>Row</th>
            <th className={th}>Column</th>
            <th className={th}>Problem</th>
          </tr>
        }
      >
        {issues.map((issue, i) => (
          <tr key={i}>
            <td className={`${td} whitespace-nowrap`}>{issue.rowNumber ?? '—'}</td>
            <td className={`${td} font-mono text-xs`}>{issue.field ?? '—'}</td>
            <td className={`${td} text-danger`}>{readable(issue.message)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
