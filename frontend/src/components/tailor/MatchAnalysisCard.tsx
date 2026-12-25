import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { MatchAnalysis } from "../../types";

interface MatchAnalysisCardProps {
  analysis: MatchAnalysis;
  validationWarnings: string[];
  learningSkills?: string[];
  onMissingSkillAction?: (
    skillName: string,
    action: "add_to_profile" | "mark_as_learning"
  ) => Promise<void>;
}

function ScoreBar({
  label,
  weight,
  score,
}: {
  label: string;
  weight: string;
  score: number;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-600 font-medium">
          {label} <span className="text-slate-400">({weight})</span>
        </span>
        <span className="font-semibold text-slate-900">{score}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all"
          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
        />
      </div>
    </div>
  );
}

export function MatchAnalysisCard({
  analysis,
  validationWarnings,
  learningSkills = [],
  onMissingSkillAction,
}: MatchAnalysisCardProps) {
  const [openMenuSkill, setOpenMenuSkill] = useState<string | null>(null);
  const [busySkill, setBusySkill] = useState<string | null>(null);

  const learningSet = new Set(
    learningSkills.map((s) => s.trim().toLowerCase())
  );

  const scoreColor =
    analysis.overall_score >= 75
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : analysis.overall_score >= 50
      ? "text-indigo-700 bg-indigo-50 border-indigo-200"
      : "text-amber-700 bg-amber-50 border-amber-200";

  const triggerAction = async (
    skillName: string,
    action: "add_to_profile" | "mark_as_learning"
  ) => {
    if (!onMissingSkillAction) return;
    setBusySkill(skillName);
    setOpenMenuSkill(null);
    try {
      await onMissingSkillAction(skillName, action);
    } finally {
      setBusySkill(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
      {/* Header & Overall Score */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-semibold text-slate-900">
            Job Compatibility & Match Score
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Transparent breakdown comparing your Master Profile against job
            requirements.
          </p>
        </div>
        <div
          className={`px-4 py-2 rounded-xl border text-center ${scoreColor}`}
        >
          <div className="text-2xl font-bold leading-none">
            {analysis.overall_score}%
          </div>
          <div className="text-[11px] font-medium mt-1">Match Score</div>
        </div>
      </div>

      {/* Validation Warnings (Hallucination Guardrail) */}
      {validationWarnings.length > 0 && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              Guardrail Validation Warnings ({validationWarnings.length})
            </span>
          </div>
          {validationWarnings.map((w, idx) => (
            <p key={idx}>• {w}</p>
          ))}
        </div>
      )}

      {/* Breakdown Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <ScoreBar
          label="Required Skills"
          weight="60%"
          score={analysis.score_breakdown.required_skills_score}
        />
        <ScoreBar
          label="Preferred Skills"
          weight="20%"
          score={analysis.score_breakdown.preferred_skills_score}
        />
        <ScoreBar
          label="Experience & Projects"
          weight="20%"
          score={analysis.score_breakdown.experience_relevance_score}
        />
      </div>

      {/* Skills Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200 space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4" />
            <span>Matched Skills ({analysis.matched_skills.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analysis.matched_skills.length === 0 ? (
              <span className="text-slate-400">None detected</span>
            ) : (
              analysis.matched_skills.map((s, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800"
                >
                  {s}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-red-50/50 border border-red-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-red-800">
              <XCircle className="w-4 h-4" />
              <span>
                Missing Required ({analysis.missing_required_skills.length})
              </span>
            </div>
            {onMissingSkillAction &&
              analysis.missing_required_skills.length > 0 && (
                <span className="text-[10px] text-red-600">
                  Click + to act
                </span>
              )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analysis.missing_required_skills.length === 0 ? (
              <span className="text-emerald-700">
                No missing required skills!
              </span>
            ) : (
              analysis.missing_required_skills.map((s, idx) => {
                const isLearning = learningSet.has(s.trim().toLowerCase());
                const isOpen = openMenuSkill === s;
                const isBusy = busySkill === s;

                return (
                  <div key={`${s}-${idx}`} className="relative inline-block">
                    <div
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                        isLearning
                          ? "bg-amber-50 border-amber-300 text-amber-900"
                          : "bg-white border-red-200 text-red-800"
                      }`}
                    >
                      <span>{s}</span>
                      {isLearning && (
                        <span className="text-[10px] font-semibold text-amber-700">
                          (Learning)
                        </span>
                      )}
                      {onMissingSkillAction && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setOpenMenuSkill(isOpen ? null : s)
                          }
                          className="ml-0.5 w-4 h-4 rounded-full bg-red-100 hover:bg-red-200 text-red-800 inline-flex items-center justify-center cursor-pointer"
                          title="Add to Profile or Mark as Learning"
                        >
                          {isBusy ? (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>

                    {isOpen && (
                      <div className="absolute left-0 top-full mt-1 z-20 w-48 rounded-lg bg-white border border-slate-200 shadow-lg p-1.5 space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            void triggerAction(s, "add_to_profile")
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-emerald-50 text-slate-800 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <div>
                            <div className="font-semibold text-[11px]">
                              Add to Profile
                            </div>
                            <div className="text-[10px] text-slate-500">
                              I have this skill (adds to CV)
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void triggerAction(s, "mark_as_learning")
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-amber-50 text-slate-800 flex items-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <div>
                            <div className="font-semibold text-[11px]">
                              Mark as Learning
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Save for later (not on CV)
                            </div>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-indigo-50/50 border border-indigo-200 space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-indigo-800">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Possessed Preferred ({analysis.possessed_preferred_skills.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analysis.possessed_preferred_skills.length === 0 ? (
              <span className="text-slate-400">None detected</span>
            ) : (
              analysis.possessed_preferred_skills.map((s, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800"
                >
                  {s}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Strengths & Gaps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
          <p className="font-semibold text-slate-800">Strengths</p>
          <ul className="list-disc list-inside space-y-1 text-slate-600">
            {analysis.strengths.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
          <p className="font-semibold text-slate-800">Gaps</p>
          <ul className="list-disc list-inside space-y-1 text-slate-600">
            {analysis.gaps.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Mandatory Disclaimer */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-900 text-xs">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Note:</strong> {analysis.disclaimer}
        </span>
      </div>
    </div>
  );
}
