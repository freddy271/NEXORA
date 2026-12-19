import { PageContainer, PageHeader } from "@/components/page-header";
import { FinanceNav } from "@/features/finance/components/finance-nav";

export default function FinanceLayout({ children }: LayoutProps<"/finance">) {
  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4 print:hidden">
        <PageHeader title="Finances" description="Invoices, estimates, payments and expenses in one place." />
        <FinanceNav />
      </div>
      {children}
    </PageContainer>
  );
}
