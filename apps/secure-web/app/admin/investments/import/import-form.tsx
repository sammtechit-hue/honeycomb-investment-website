'use client';

import {
  BULK_INVESTMENT_MAX_ROWS,
  bulkInvestmentCreateRequestSchema,
} from '@investment-platform/contracts/investment-bulk-create';
import { BulkImport, type ImportColumn } from '@/components/admin/bulk-import';

// Columns of POST /admin/investment/bulk (bulkInvestmentRowSchema). The API
// refuses any other column. rowNumber comes from the line in the file.
const COLUMNS: ImportColumn[] = [
  { key: 'investorId', required: true, hint: 'The investor’s id (open the investor in the admin; it’s the last part of the address).' },
  { key: 'projectId', required: true, hint: 'The project’s id (from the project’s admin address).' },
  { key: 'amount', required: true, hint: 'Amount in taka, digits only (e.g. 500000).' },
  { key: 'investmentType', required: true, hint: 'fixed (fixed rate) or unfixed (Islamic profit sharing).' },
  { key: 'disbursementPeriod', required: true, hint: 'monthly, quarterly, half_yearly or yearly.' },
  {
    key: 'investmentPeriodMonths',
    required: true,
    hint: 'Term in whole months; must be a multiple of the payout period (e.g. 12 for yearly).',
  },
  { key: 'investmentDate', required: true, hint: 'Date the money was invested, as YYYY-MM-DD.' },
  { key: 'status', required: false, hint: 'pending, active, rejected or closed. Empty means active.' },
  { key: 'agreementEndDate', required: false, hint: 'YYYY-MM-DD.' },
  { key: 'agreementPlace', required: false, hint: 'Where the agreement was signed, up to 150 characters.' },
  { key: 'deedOffical', required: false, hint: 'Official deed reference.' },
  { key: 'deedGoverment', required: false, hint: 'Government deed reference.' },
  { key: 'chequeGiven', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'cashVoucharGiven', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'souvenirGiven', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'isSouvenirApplicable', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'certificateGiven', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'isCertificateApplicable', required: false, boolean: true, hint: 'yes or no.' },
  { key: 'specialInstruction', required: false, hint: 'Up to 1000 characters.' },
];

export function InvestmentImportForm() {
  return (
    <BulkImport
      endpoint="/api/admin/investment/bulk"
      columns={COLUMNS}
      schema={bulkInvestmentCreateRequestSchema}
      maxRows={BULK_INVESTMENT_MAX_ROWS}
      templateName="investments-template.csv"
      noun={['investment', 'investments']}
      idKey="investmentId"
      hrefFor={(id) => `/admin/investments/${id}`}
    />
  );
}
