'use client';

import { BULK_IMPORT_MAX_ROWS, bulkInvestorImportRequestSchema } from '@investment-platform/contracts/investor-bulk-import';
import { BulkImport, type ImportColumn } from '@/components/admin/bulk-import';

// Columns of POST /admin/investor/bulk (bulkInvestorRowSchema). The API
// refuses any other column. rowNumber comes from the line in the file.
const COLUMNS: ImportColumn[] = [
  { key: 'fullname', required: true, hint: 'Full name, 3–150 characters.' },
  { key: 'email', required: true, hint: 'Sign-in email. Must not already be used.' },
  { key: 'phone', required: true, hint: 'Bangladeshi mobile number. Must not already be used.' },
  { key: 'nidNumber', required: true, hint: 'NID number: 10, 13 or 17 digits.' },
  { key: 'nidFront', required: true, hint: 'Web address of the NID front image.' },
  { key: 'nidBack', required: true, hint: 'Web address of the NID back image.' },
  { key: 'photo', required: true, hint: 'Web address of the investor’s photo.' },
  {
    key: 'password',
    required: false,
    hint: 'Leave empty to use the standard first password set on the server. At least 6 characters with a letter and a number.',
  },
  { key: 'category', required: false, hint: 'bronze, silver, gold, diamond, platinum or titanium. Empty means bronze.' },
  { key: 'address', required: false, hint: 'Postal address.' },
  { key: 'profession', required: false, hint: 'Profession.' },
  { key: 'workplace', required: false, hint: 'Workplace.' },
  { key: 'selectedBank', required: false, hint: 'Bank details: city_bank or others. Needed if any bank column is filled.' },
  { key: 'bankName', required: false, hint: 'Needed if any bank column is filled.' },
  { key: 'accountName', required: false, hint: 'Needed if any bank column is filled.' },
  { key: 'accountNumber', required: false, hint: 'Digits and hyphens. Needed if any bank column is filled.' },
  { key: 'routingNumber', required: false, hint: 'Digits only.' },
  { key: 'accountType', required: false, hint: 'savings or current.' },
  { key: 'branchName', required: false, hint: 'Branch name.' },
  { key: 'nomineeName', required: false, hint: 'Nominee: name, phone and relation are needed if any nominee column is filled.' },
  { key: 'nomineePhone', required: false, hint: 'Nominee’s mobile number.' },
  { key: 'relation', required: false, hint: 'Relation to the investor, 2–50 characters.' },
  { key: 'nomineeNidNumber', required: false, hint: 'Nominee’s NID number.' },
];

export function InvestorImportForm() {
  return (
    <BulkImport
      endpoint="/api/admin/investor/bulk"
      columns={COLUMNS}
      schema={bulkInvestorImportRequestSchema}
      maxRows={BULK_IMPORT_MAX_ROWS}
      templateName="investors-template.csv"
      noun={['investor', 'investors']}
      idKey="investorId"
      hrefFor={(id) => `/admin/investors/${id}`}
    />
  );
}
