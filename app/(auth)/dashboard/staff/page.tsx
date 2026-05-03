"use client";

import { useEffect, useState } from "react";
import {
  Phone,
  CheckCircle2,
  Clock,
  Calendar,
  TrendingUp,
  Users,
  RefreshCw,
  AlertTriangle,
  Bell,
} from "lucide-react";
import { useAuth } from "@/app/components/auth-context";
import Link from "next/link";
import type { DashboardStats } from "@/lib/db";

/* ─── Staff Dashboard ───
 * Independent staff view - can be modified without affecting admin dashboard
 */

export default function StaffDashboardPage() {
  const { currentUser } = useAuth();
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date>(new Date());

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setData(await res.json());
      setRefreshedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = data?.stats;

  // Staff-specific stats
  const myLeads = stats?.totalLeads ?? 0;
  const pendingCalls = stats?.pendingFollowups ?? 0;
  const admittedToday = stats?.admittedToday ?? 0;
  const inProgress = stats?.inProgressLeads ?? 0;

  const quickActions = [
    { label: "My Leads", href: "/leads", icon: Users, color: "bg-blue-500" },
    { label: "Today's Calls", href: "/call-lists/my", icon: Phone, color: "bg-emerald-500" },
    { label: "Calendar", href: "#", icon: Calendar, color: "bg-amber-500" },
  ];

  return (
    <div className="grid gap-5">
      {/* Welcome Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Hello, {currentUser?.name?.split(" ")[0] ?? "Counselor"}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Ready to make some calls? Last updated {refreshedAt.toLocaleTimeString()}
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

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-gray-100 animate-pulse h-28" />
          ))
        ) : (
          <>
            <StatCard
              label="My Leads"
              value={myLeads}
              sub="assigned to you"
              icon={Users}
              bg="from-blue-600 to-blue-700"
            />
            <StatCard
              label="Pending Calls"
              value={pendingCalls}
              sub="need follow-up"
              icon={Phone}
              bg="from-amber-500 to-amber-600"
              alert={pendingCalls > 5}
            />
            <StatCard
              label="Admitted Today"
              value={admittedToday}
              sub="conversions"
              icon={CheckCircle2}
              bg="from-emerald-500 to-emerald-600"
            />
            <StatCard
              label="In Progress"
              value={inProgress}
              sub="active leads"
              icon={TrendingUp}
              bg="from-indigo-500 to-indigo-600"
            />
          </>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-3 gap-3">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              href={action.href}
              className="flex items-center gap-3 p-4 rounded-xl bg-white shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
            >
              <div className={`${action.color} rounded-lg p-2`}>
                <Icon className="h-5 w-5 text-white" />
              </div>
              <span className="font-semibold text-gray-700">{action.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Upcoming Follow-ups */}
        <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="h-4 w-4 text-blue-500" />
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">
              Today's Priority
            </h2>
          </div>

          {loading ? (
            <div className="space-y-2">
              <div className="h-16 rounded-lg bg-gray-100 animate-pulse" />
              <div className="h-16 rounded-lg bg-gray-100 animate-pulse" />
            </div>
          ) : (
            <div className="space-y-3">
              {/* Placeholder - would load from API */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-amber-50 border border-amber-100">
                <div>
                  <p className="font-semibold text-gray-800">Rahul Sharma</p>
                  <p className="text-xs text-gray-500">Follow-up due · Suncity</p>
                </div>
                <Link
                  href="/leads"
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Call
                </Link>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50 border border-blue-100">
                <div>
                  <p className="font-semibold text-gray-800">Priya Patel</p>
                  <p className="text-xs text-gray-500">New lead · Madhapur</p>
                </div>
                <Link
                  href="/leads"
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Call
                </Link>
              </div>

              <div className="text-center pt-2">
                <Link
                  href="/leads"
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                >
                  View all my leads →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Performance Summary */}
        <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">
              My Performance
            </h2>
          </div>

          {loading ? (
            <div className="h-32 rounded-lg bg-gray-100 animate-pulse" />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-4 rounded-xl bg-gray-50">
                  <div className="text-2xl font-bold text-emerald-600">
                    {admittedToday}
                  </div>
                  <div className="text-xs text-gray-500 uppercase">Admissions Today</div>
                </div>
                <div className="text-center p-4 rounded-xl bg-gray-50">
                  <div className="text-2xl font-bold text-blue-600">
                    {myLeads > 0 ? Math.round((admittedToday / myLeads) * 100) : 0}%
                  </div>
                  <div className="text-xs text-gray-500 uppercase">Conversion Rate</div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-100">
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-indigo-500 flex items-center justify-center shrink-0">
                    <Bell className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-indigo-800 uppercase tracking-wide">
                      Daily Goal
                    </p>
                    <p className="text-xs text-indigo-600 mt-0.5">
                      Target: 10 calls today. Check your call list for pending follow-ups.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Branch Info */}
      <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 p-5 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">{currentUser?.currentBranch?.name ?? "No Branch"}</h3>
            <p className="text-sm text-blue-100">
              You're assigned to this branch · Call center active
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold">{currentUser?.name?.[0] ?? "S"}</div>
            <div className="text-xs text-blue-200">Staff</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Components ─── */

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  bg,
  alert,
}: {
  label: string;
  value: number;
  sub: string;
  icon: React.ElementType;
  bg: string;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl bg-gradient-to-br ${bg} p-4 text-white shadow-lg ${
        alert ? "ring-2 ring-red-400" : ""
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <Icon className="h-5 w-5 opacity-80" />
        {alert && <AlertTriangle className="h-4 w-4 text-red-200" />}
      </div>
      <div className="text-3xl font-extrabold tracking-tight">{value}</div>
      <div className="text-xs font-medium opacity-80 uppercase tracking-wide">{label}</div>
      <div className="text-xs opacity-60 mt-0.5">{sub}</div>
    </div>
  );
}
