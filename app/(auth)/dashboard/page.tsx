"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  TrendingDown,
  Users,
  CheckCircle2,
  Bell,
  Zap,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/app/components/auth-context";
import type { DashboardStats, UserLeadStats } from "@/lib/db";

/* ─── Donut chart (SVG, no library) ─── */
function DonutChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    return (
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="54" fill="none" stroke="#334155" strokeWidth="20" />
        <text x="70" y="76" textAnchor="middle" fill="#94a3b8" fontSize="13">No data</text>
      </svg>
    );
  }
  const r = 54, cx = 70, cy = 70;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const slices = data.map((d) => {
    const dash = (d.value / total) * circumference;
    const slice = { ...d, dash, offset };
    offset += dash;
    return slice;
  });
  const center = total >= 1000 ? `${(total / 1000).toFixed(1)}K` : String(total);
  return (
    <svg width="140" height="140" viewBox="0 0 140 140">
      {slices.map((s) => (
        <circle
          key={s.label}
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={s.color}
          strokeWidth="20"
          strokeDasharray={`${s.dash} ${circumference - s.dash}`}
          strokeDashoffset={-s.offset + circumference / 4}
          style={{ transform: "rotate(-90deg)", transformOrigin: `${cx}px ${cy}px` }}
        />
      ))}
      <text x={cx} y={cy - 5} textAnchor="middle" fill="white" fontSize="18" fontWeight="700">{center}</text>
      <text x={cx} y={cy + 12} textAnchor="middle" fill="#94a3b8" fontSize="9">LEADS</text>
    </svg>
  );
}

/* ─── Bar chart (CSS, no library) ─── */
const BAR_MAX_H = 120; // px — maximum bar height

function BarChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-3" style={{ height: 160 }}>
      {data.map((bar) => {
        const barH = Math.max(Math.round((bar.value / max) * BAR_MAX_H), 4);
        return (
          <div key={bar.label} className="flex flex-col items-center gap-1 flex-1 min-w-0">
            <span className="text-xs font-bold text-gray-700 tabular-nums">
              {bar.value.toLocaleString()}
            </span>
            <div
              className="w-full rounded-t-lg transition-all duration-500"
              style={{ height: barH, background: bar.color }}
            />
            <span
              className="text-center text-gray-500 font-medium leading-tight truncate w-full"
              style={{ fontSize: "9px" }}
            >
              {bar.label.toUpperCase()}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const FUNNEL_COLORS: Record<string, string> = {
  New: "#3b82f6",
  "In Progress": "#6366f1",
  Closed: "#64748b",
  Admitted: "#10b981",
};

const PRIORITY_COLORS = [
  { label: "HIGH", color: "#ef4444" },
  { label: "MEDIUM", color: "#f59e0b" },
  { label: "LOW", color: "#10b981" },
];

/* ─── Page ─── */
export default function DashboardPage() {
  const { currentUser } = useAuth();
  const router = useRouter();

  // Redirect staff to their specific dashboard
  useEffect(() => {
    if (currentUser?.role === "staff") {
      router.replace("/dashboard/staff");
    }
  }, [currentUser, router]);

  const branchId = currentUser?.currentBranch?.id ?? null;
  const [data, setData] = useState<DashboardStats | null>(null);
  const [counselorStats, setCounselorStats] = useState<UserLeadStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date>(new Date());

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, statsRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/leads/stats"),
      ]);
      if (!dashRes.ok) {
        const body = await dashRes.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${dashRes.status}`);
      }
      setData(await dashRes.json());
      if (statsRes.ok) {
        const payload = await statsRes.json().catch(() => ({}));
        setCounselorStats(payload?.data ?? []);
      }
      setRefreshedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  // Re-fetch whenever the active branch changes (branchId is null = "All Branches")
  const prevBranchId = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (prevBranchId.current === undefined) {
      // First render — load immediately
      prevBranchId.current = branchId;
      load();
    } else if (prevBranchId.current !== branchId) {
      prevBranchId.current = branchId;
      load();
    }
  }, [branchId]);

  /* ── derived UI values ── */
  const stats = data?.stats;
  const priorityData = data
    ? [
        { label: "High", value: data.priority.high, color: "#ef4444" },
        { label: "Medium", value: data.priority.medium, color: "#f59e0b" },
        { label: "Low", value: data.priority.low, color: "#10b981" },
      ]
    : [];

  const funnelData = (data?.funnel ?? []).map((f) => ({
    ...f,
    color: FUNNEL_COLORS[f.label] ?? "#94a3b8",
  }));

  const cards = stats
    ? [
        {
          label: "TOTAL LEADS",
          value: stats.totalLeads.toLocaleString(),
          sub: `${stats.inProgressLeads.toLocaleString()} in progress`,
          trendUp: true,
          bg: "from-[#1a3a6e] to-[#1e4080]",
          icon: Users,
          iconBg: "bg-blue-500/30",
        },
        {
          label: "ADMITTED TODAY",
          value: stats.admittedToday.toLocaleString(),
          sub: "converted today",
          trendUp: stats.admittedToday > 0,
          bg: "from-[#4c1d95] to-[#5b21b6]",
          icon: CheckCircle2,
          iconBg: "bg-purple-400/30",
        },
        {
          label: "PENDING FOLLOW-UPS",
          value: stats.pendingFollowups.toLocaleString(),
          sub:
            stats.overdueFollowups > 0
              ? `${stats.overdueFollowups} overdue`
              : "all on schedule",
          trendUp: stats.overdueFollowups === 0,
          bg: "from-[#92400e] to-[#b45309]",
          icon: Zap,
          iconBg: "bg-amber-400/30",
        },
        {
          label: "PROJECTED LEADS",
          value: data
            ? (stats.totalLeads + Math.round(stats.inProgressLeads * 0.4)).toLocaleString()
            : "—",
          sub: "based on pipeline",
          trendUp: stats.inProgressLeads > 0,
          bg: "from-[#065f46] to-[#047857]",
          icon: TrendingUp,
          iconBg: "bg-emerald-400/30",
        },
      ]
    : [];

  const alerts: { type: "warning" | "danger"; title: string; message: string }[] = [];
  if (stats) {
    if (stats.overdueFollowups > 0) {
      alerts.push({
        type: "warning",
        title: `${stats.overdueFollowups} overdue follow-up${stats.overdueFollowups > 1 ? "s" : ""}`,
        message: "These leads have missed their scheduled follow-up date.",
      });
    }
    if (data && data.priority.total > 0 && data.priority.high / data.priority.total > 0.5) {
      alerts.push({
        type: "danger",
        title: "High Priority Queue Spike",
        message: `${Math.round((data.priority.high / data.priority.total) * 100)}% of leads are high-priority — assign counselors immediately.`,
      });
    }
    if (alerts.length === 0) {
      alerts.push({
        type: "warning",
        title: "All systems normal",
        message: "No critical follow-up issues detected.",
      });
    }
  }

  return (
    <div className="grid gap-5">
      {/* Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Last updated {refreshedAt.toLocaleTimeString()}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl bg-gray-100 animate-pulse h-36" />
            ))
          : cards.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className={`rounded-2xl bg-gradient-to-br ${s.bg} p-5 text-white shadow-lg`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`${s.iconBg} rounded-xl p-2.5`}>
                      <Icon className="h-5 w-5 text-white" />
                    </div>
                    <span className="text-xs font-semibold tracking-widest opacity-70 text-right max-w-[100px] leading-tight">
                      {s.label}
                    </span>
                  </div>
                  <div className="text-4xl font-extrabold tracking-tight mb-2">{s.value}</div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {s.trendUp ? (
                      <TrendingUp className="h-3.5 w-3.5 text-green-300" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-red-300" />
                    )}
                    <span className="opacity-80">{s.sub}</span>
                  </div>
                </div>
              );
            })}
      </div>

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Lead Conversion Funnel */}
        <div className="lg:col-span-2 rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">
            Lead Conversion Funnel
          </h2>
          {loading ? (
            <div className="h-40 rounded-lg bg-gray-100 animate-pulse" />
          ) : funnelData.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-gray-400 text-sm">No data</div>
          ) : (
            <BarChart data={funnelData} />
          )}
        </div>

        {/* AI Priority Distribution */}
        <div className="rounded-2xl bg-[#1a2744] shadow-sm p-5 text-white">
          <h2 className="text-sm font-bold uppercase tracking-wide mb-1 text-slate-300">
            Priority Distribution
          </h2>
          <div className="flex items-center gap-2 mb-2">
            {PRIORITY_COLORS.map((p) => (
              <span key={p.label} className="flex items-center gap-1 text-xs">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
                <span className="text-slate-400 uppercase text-[10px] font-semibold">{p.label}</span>
              </span>
            ))}
          </div>
          {loading ? (
            <div className="h-36 rounded-lg bg-white/10 animate-pulse mt-2" />
          ) : (
            <>
              <div className="flex justify-center my-1">
                <DonutChart data={priorityData} />
              </div>
              <div className="grid grid-cols-3 gap-1 mt-1">
                {priorityData.map((p) => {
                  const pct =
                    data && data.priority.total > 0
                      ? Math.round((p.value / data.priority.total) * 100)
                      : 0;
                  return (
                    <div key={p.label} className="text-center">
                      <div className="text-lg font-bold" style={{ color: p.color }}>{pct}%</div>
                      <div className="text-[10px] text-slate-500 uppercase">{p.label}</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Counselor Stats ── */}
      {(loading || counselorStats.length > 0) && (
        <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">
            Counselor Stats {!loading && `(${counselorStats.length})`}
          </h2>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-10 rounded-lg bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {["Counselor", "New", "In Progress", "Closed", "Admitted", "Total"].map((h) => (
                      <th key={h} className="text-left text-xs text-gray-400 font-semibold pb-2 border-b border-gray-100 pr-4">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {counselorStats.map((stat) => (
                    <tr key={stat.name} className="border-b border-gray-50 last:border-0">
                      <td className="py-2.5 pr-4 font-semibold text-gray-800">{stat.name}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-gray-600">{stat.new}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-gray-600">{stat.inProgress}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-gray-600">{stat.closed}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-emerald-600 font-semibold">{stat.admitted}</td>
                      <td className="py-2.5 tabular-nums font-bold text-gray-800">{stat.totalLeads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Bottom row ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Telecaller Leaderboard */}
        <div className="lg:col-span-2 rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">
            Telecaller Leaderboard (Today)
          </h2>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-10 rounded-lg bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : !data || data.leaderboard.length === 0 ? (
            <p className="text-sm text-gray-400">No activity recorded today.</p>
          ) : (
            <table className="w-full text-sm" style={{ marginTop: 0 }}>
              <thead>
                <tr>
                  {["#", "Name", "Leads", "Calls", "Admissions"].map((h) => (
                    <th key={h} className="text-left text-xs text-gray-400 font-semibold pb-2 border-b border-gray-100">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.leaderboard.map((row, idx) => (
                  <tr key={row.name} className="border-b border-gray-50 last:border-0">
                    <td className="py-3 pr-3">
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{
                          background: idx === 0 ? "#f59e0b" : idx === 1 ? "#6366f1" : "#94a3b8",
                        }}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-3 font-semibold text-gray-800">{row.name}</td>
                    <td className="py-3 text-gray-600 tabular-nums">{row.leads}</td>
                    <td className="py-3 text-gray-600 tabular-nums">{row.calls}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold tabular-nums">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {row.admissions}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Alerts */}
        <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">
              Alerts
            </h2>
          </div>

          {loading ? (
            <div className="space-y-2">
              <div className="h-20 rounded-xl bg-gray-100 animate-pulse" />
              <div className="h-20 rounded-xl bg-gray-100 animate-pulse" />
            </div>
          ) : (
            alerts.map((alert, i) => (
              <div
                key={i}
                className={`rounded-xl border p-4 ${
                  alert.type === "danger"
                    ? "bg-red-50 border-red-200"
                    : "bg-amber-50 border-amber-200"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                      alert.type === "danger" ? "bg-red-500" : "bg-amber-400"
                    }`}
                  >
                    {alert.type === "danger" ? (
                      <Zap className="h-4 w-4 text-white" />
                    ) : (
                      <Bell className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div>
                    <p
                      className={`text-xs font-bold uppercase tracking-wide ${
                        alert.type === "danger" ? "text-red-700" : "text-amber-800"
                      }`}
                    >
                      {alert.title}
                    </p>
                    <p
                      className={`text-xs mt-0.5 ${
                        alert.type === "danger" ? "text-red-600" : "text-amber-700"
                      }`}
                    >
                      {alert.message}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}

          <div className="mt-auto pt-2 border-t border-gray-100">
            <p className="text-xs text-gray-400">
              {refreshedAt.toLocaleTimeString()} · auto-updates on refresh
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
