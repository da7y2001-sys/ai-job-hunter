import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  FileText,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { getDashboard, getHealth } from "../api/client";
import type { DashboardSummary, HealthResponse, NavSection } from "../types";

interface DashboardPageProps {
  onNavigate?: (section: NavSection) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthData, summaryData] = await Promise.all([
        getHealth(),
        getDashboard(),
      ]);
      setHealth(healthData);
      setSummary(summaryData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reach backend API"
      );
      setHealth(null);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
          <p className="text-sm text-slate-500 mt-1">
            Overview of your Master Profile, recent job analyses, and system status.
          </p>
        </div>
        <button
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Real Database Stats */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Master Profile</span>
              <UserCheck className="w-4 h-4 text-indigo-600" />
            </div>
            {summary.profile_exists ? (
              <>
                <p className="text-lg font-bold text-slate-900 truncate">
                  {summary.profile_name}
                </p>
                <p className="text-xs font-medium text-indigo-700">
                  {summary.profile_track_name || "Default Profile"}
                  {summary.profiles_count && summary.profiles_count > 1
                    ? ` (+${summary.profiles_count - 1} more tracks)`
                    : ""}
                </p>
                <p className="text-xs text-slate-500">
                  {summary.skills_count} skills • {summary.experiences_count} experiences •{" "}
                  {summary.projects_count} projects
                </p>
              </>
            ) : (
              <div>
                <p className="text-sm font-semibold text-amber-700">
                  Not configured yet
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate("profile")}
                    className="text-xs text-indigo-600 hover:underline mt-1 cursor-pointer"
                  >
                    Upload CV now →
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Tailored Applications</span>
              <FileText className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900">
              {summary.total_applications}
            </p>
            <p className="text-xs text-slate-500">
              Saved tailored CV versions
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Average Match Score</span>
              <BarChart3 className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900">
              {summary.average_match_score !== null
                ? `${summary.average_match_score}%`
                : "—"}
            </p>
            <p className="text-xs text-slate-500">
              Estimated compatibility average
            </p>
          </div>
        </div>
      )}

      {/* Recent Analyzed Jobs */}
      {summary && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-indigo-600" />
              <h3 className="font-semibold text-slate-900">
                Latest Analyzed Jobs (Last 3)
              </h3>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("tailor")}
                className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
              >
                + Analyze New Job
              </button>
            )}
          </div>

          {summary.recent_jobs.length === 0 ? (
            <p className="text-xs text-slate-400">
              No jobs analyzed yet. Use AI CV Tailor to analyze a job description.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recent_jobs.map((job) => (
                <div
                  key={job.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {job.title}{" "}
                      <span className="text-slate-500 font-normal">
                        — {job.company}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {job.parsed_requirements.required_skills.length} required skills •{" "}
                      {job.parsed_requirements.preferred_skills.length} preferred skills
                    </p>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(job.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* System Health Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4">
          <Activity className="w-5 h-5 text-indigo-600" />
          <h3 className="font-semibold text-slate-900">System Health</h3>
        </div>

        {loading && (
          <p className="text-sm text-slate-500">
            Checking backend & MongoDB Atlas status...
          </p>
        )}

        {!loading && error && (
          <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Backend Unreachable</p>
              <p className="text-red-700 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {!loading && health && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500 uppercase tracking-wide">
                API Server
              </p>
              <div className="flex items-center gap-2 mt-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span className="font-semibold text-slate-900">
                  Running ({health.service})
                </span>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500 uppercase tracking-wide">
                MongoDB Atlas
              </p>
              <div className="flex items-center gap-2 mt-1.5">
                {health.database === "connected" ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="font-semibold text-emerald-700">
                      Connected
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="font-semibold text-amber-700">
                      {health.database}
                    </span>
                  </>
                )}
              </div>
              {health.database_error && (
                <p className="text-xs text-red-600 mt-2 break-all">
                  {health.database_error}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
