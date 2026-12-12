import type { Metadata } from 'next';
import { FormCard } from '@/components/dashboard/form';
import { PageHeader } from '@/components/dashboard/ui';
import { requireStaff } from '@/lib/admin';
import { InvestmentImportForm } from './import-form';

export const metadata: Metadata = {
  title: 'Import investments · HoneyComb Admin',
};

export default async function ImportInvestmentsPage() {
  await requireStaff('/admin/investments/import');

  return (
    <>
      <PageHeader
        eyebrow="Investments"
        title="Import investments"
        description="Add existing investments from a spreadsheet saved as CSV. Rows are active by default and earn profit like any other active investment, after the counting delay set in Settings."
      />
      <FormCard
        title="Upload a CSV file"
        description="Use the template’s header row. Investors and projects must already exist. If any row has a problem, no investments are created."
      >
        <InvestmentImportForm />
      </FormCard>
    </>
  );
}
