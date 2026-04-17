import Link from "next/link";

export default function ReportFrameworkDashboardNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-zinc-900">Dashboard not found</h1>
      <Link href="/reports/framework" className="text-sm text-indigo-600 hover:underline">
        ← Pivot dashboards
      </Link>
    </div>
  );
}
