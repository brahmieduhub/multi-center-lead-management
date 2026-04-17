import Link from "next/link";
import { listDashboards } from "@/lib/report-framework/dashboards/presets";

export const metadata = {
  title: "Pivot dashboards",
  description: "Configurable pivot layouts backed by the same database as the app.",
};

export default function ReportFrameworkIndexPage() {
  const items = listDashboards();
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Pivot dashboards</h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-600">
          Preset layouts with pivot tables and charts. With{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 text-xs">REPORT_DATA_SOURCE=sql-postgres</code>{" "}
          and <code className="rounded bg-zinc-100 px-1 py-0.5 text-xs">REPORT_SQL_TABLES</code>, data is read from
          the same Postgres URL as the rest of this app (<code className="rounded bg-zinc-100 px-1 py-0.5 text-xs">POSTGRES_URL</code> /{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 text-xs">DATABASE_URL</code>).
        </p>
      </div>
      <ul className="space-y-3">
        {items.map((d) => (
          <li key={d.id}>
            <Link
              href={`/reports/framework/${d.id}`}
              className="block rounded-lg border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow"
            >
              <h2 className="font-medium text-zinc-900">{d.title}</h2>
              {d.description ? (
                <p className="mt-1 text-sm text-zinc-600">{d.description}</p>
              ) : null}
              <p className="mt-2 text-xs text-indigo-600">Open dashboard →</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-zinc-500">
        <Link href="/reports" className="text-indigo-600 hover:underline">
          ← Leads reports
        </Link>
      </p>
    </div>
  );
}
