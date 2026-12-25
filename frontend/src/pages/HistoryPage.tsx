import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  History as HistoryIcon,
  Layers,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  downloadTailoredPdf,
  listTailoredApplications,
  updateTailoredApplication,
} from "../api/client";
import type { TailoredApplicationResponse } from "../types";

interface HistoryPageProps {
  onOpenApplication: (app: TailoredApplicationResponse) => void;
}

export function HistoryPage({ onOpenApplication }: HistoryPageProps) {
  const [applications, setApplications] = useState<
    TailoredApplicationResponse[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTailoredApplications();
      setApplications(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load application history."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleStatusChange = async (
    id: string,
    newStatus: "draft" | "finalized" | "applied"
  ) => {
    setBusyId(id);
    setError(null);
    try {
      const updated = await updateTailoredApplication(id, { status: newStatus });
      setApplications((prev) =>
        prev.map((item) => (item.id === id ? updated : item))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update status."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (app: TailoredApplicationResponse) => {
    setBusyId(app.id);
    setError(null);
    try {
      const filename = `${app.tailored_cv.full_name}_${app.company}_CV.pdf`.replace(
        /\s+/g,
        "_"
      );
      await downloadTailoredPdf(app.id, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to download PDF.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">History</h2>
          <p className="text-sm text-slate-500 mt-1">
            All previously analyzed jobs and tailored CV versions saved in MongoDB.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHistory()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading tailored applications...
          </div>
        ) : applications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <HistoryIcon className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              No tailored CVs yet
            </p>
            <p className="text-xs text-slate-400">
              Go to AI CV Tailor to analyze a job and generate your first tailored CV.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                  <th className="py-3 px-4">Job Title</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Profile Track</th>
                  <th className="py-3 px-4">Match Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((app) => {
                  const score = app.match_analysis.overall_score;
                  const scoreBadge =
                    score >= 75
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : score >= 50
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                      : "bg-amber-50 text-amber-700 border-amber-200";

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4 font-medium text-slate-900">
                        {app.job_title}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {app.company}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                          title={`Profile ID: ${app.profile_id}`}
                        >
                          <Layers className="w-3 h-3 text-indigo-600" />
                          {app.profile_name || "Default Profile"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-semibold ${scoreBadge}`}
                        >
                          {score}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={busyId === app.id}
                          value={app.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              app.id,
                              e.target.value as "draft" | "finalized" | "applied"
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          <option value="draft">Draft</option>
                          <option value="finalized">Finalized</option>
                          <option value="applied">Applied</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {new Date(app.updated_at).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenApplication(app)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() => void handleDownload(app)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === app.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
