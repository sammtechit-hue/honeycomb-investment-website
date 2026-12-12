// A small RFC 4180 CSV reader for the bulk import screens: comma-separated,
// fields may be wrapped in double quotes ("" is a literal quote, and quoted
// fields may hold commas and line breaks). Handles CRLF/LF line endings and
// a UTF-8 byte-order mark (Excel adds one).

export type CsvRecord = {
  // 1-based line in the file where the record starts (the header is line 1).
  line: number;
  cells: string[];
};

export function parseCsv(text: string): { records: CsvRecord[]; error: string | null } {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  let i = 0;

  const endCell = () => {
    cells.push(cell);
    cell = '';
  };
  const endRecord = () => {
    endCell();
    records.push({ line: recordLine, cells });
    cells = [];
  };

  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      if (ch === '\n') line += 1;
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      endCell();
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      endRecord();
      i += ch === '\r' && src[i + 1] === '\n' ? 2 : 1;
      line += 1;
      recordLine = line;
      continue;
    }
    cell += ch;
    i += 1;
  }

  if (quoted) return { records: [], error: `A quoted value starting on line ${recordLine} is never closed.` };
  // The last record, unless the file ended with a line break.
  if (cell !== '' || cells.length > 0) endRecord();

  // Blank lines aren't records, including the ",,,," rows spreadsheet apps
  // leave behind when rows are cleared.
  return { records: records.filter((r) => r.cells.some((c) => c.trim() !== '')), error: null };
}

// One cell for a CSV file we write (the template download).
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
