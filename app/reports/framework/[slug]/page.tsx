import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardProvider } from "@/app/components/report-framework/dashboard/DashboardProvider";
import { DashboardShell } from "@/app/components/report-framework/dashboard/DashboardShell";
import { getDashboard } from "@/lib/report-framework/dashboards/presets";
import { dataSourceFromEnv, loadFactRows } from "@/lib/report-framework/load-fact-rows";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function ReportFrameworkDashboardPage({ params }: PageProps) {
  const { slug } = await params;
  const definition = getDashboard(slug);
  if (!definition) notFound();

  const rows = await loadFactRows(dataSourceFromEnv(), {
    dataset: definition.sqlDataset ?? "sales",
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/reports/framework"
        className="text-sm text-indigo-600 hover:underline"
      >
        ← All pivot dashboards
      </Link>
      <DashboardProvider rows={rows}>
        <DashboardShell definition={definition} />
      </DashboardProvider>
    </div>
  );
}
