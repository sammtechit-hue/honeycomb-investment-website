import type { Metadata } from 'next';
import { FormCard } from '@/components/dashboard/form';
import { Notice, PageHeader } from '@/components/dashboard/ui';
import { canManage, requireStaff } from '@/lib/admin';
import { InvestorImportForm } from './import-form';

export const metadata: Metadata = {
  title: 'Import investors · HoneyComb Admin',
};

const PATH = '/admin/investors/import';

export default async function ImportInvestorsPage() {
  const user = await requireStaff(PATH);

  return (
    <>
      <PageHeader
        eyebrow="Investors"
        title="Import investors"
        description="Add existing investors from a spreadsheet saved as CSV. Each row becomes an approved, active investor who can sign in straight away."
      />
      {canManage(user.role) ? (
        <FormCard
          title="Upload a CSV file"
          description="Use the template’s header row. KYC documents must already be online: put each image’s web address in its column. If any row has a problem, no investors are created."
        >
          <InvestorImportForm />
        </FormCard>
      ) : (
        <Notice title="Only admins can import investors">Ask an admin to run the import.</Notice>
      )}
    </>
  );
}
