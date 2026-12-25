import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileEdit,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import {
  analyzeJob,
  createTailoredApplication,
  downloadCoverLetterPdf,
  downloadTailoredPdf,
  handleMissingSkillAction,
  listProfiles,
  updateTailoredApplication,
} from "../api/client";
import { CvPreview } from "../components/preview/CvPreview";
import { MatchAnalysisCard } from "../components/tailor/MatchAnalysisCard";
import type {
  MasterProfileResponse,
  TailoredApplicationResponse,
  TailoredCV,
} from "../types";

const inputClass =
  "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent";

interface TailorPageProps {
  initialApplication?: TailoredApplicationResponse | null;
  onClearSelection?: () => void;
}

export function TailorPage({
  initialApplication,
  onClearSelection,
}: TailorPageProps) {
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rawDescription, setRawDescription] = useState("");

  const [profiles, setProfiles] = useState<MasterProfileResponse[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");

  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingCoverPdf, setDownloadingCoverPdf] = useState(false);
  const [copiedCover, setCopiedCover] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [application, setApplication] =
    useState<TailoredApplicationResponse | null>(null);
  const [editedCv, setEditedCv] = useState<TailoredCV | null>(null);
  const [editedCoverLetter, setEditedCoverLetter] = useState("");
  const [editedStatus, setEditedStatus] = useState<
    "draft" | "finalized" | "applied"
  >("draft");

  useEffect(() => {
    void listProfiles()
      .then((all) => {
        setProfiles(all);
        const def = all.find((p) => p.is_default) ?? all[0];
        if (def) {
          setSelectedProfileId((prev) => prev || def.id);
        }
      })
      .catch(() => {
        /* handled on submit if no profile exists */
      });
  }, []);

  useEffect(() => {
    if (initialApplication) {
      setApplication(initialApplication);
      setEditedCv(initialApplication.tailored_cv);
      setEditedCoverLetter(initialApplication.cover_letter);
      setEditedStatus(initialApplication.status);
      if (initialApplication.profile_id) {
        setSelectedProfileId(initialApplication.profile_id);
      }
      setIsDirty(false);
      setSaveMsg(null);
      setErrorMsg(null);
    }
  }, [initialApplication]);

  const updateCvField = (nextCv: TailoredCV) => {
    setEditedCv(nextCv);
    setIsDirty(true);
    setSaveMsg(null);
  };

  const handleClear = () => {
    setTitle("");
    setCompany("");
    setSourceUrl("");
    setRawDescription("");
    setApplication(null);
    setEditedCv(null);
    setEditedCoverLetter("");
    setEditedStatus("draft");
    setIsDirty(false);
    setSaveMsg(null);
    setErrorMsg(null);
    onClearSelection?.();
  };

  const handleAnalyzeAndTailor = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaveMsg(null);

    try {
      setStepMessage("Step 1/2: Analyzing job description with Gemini AI...");
      const job = await analyzeJob({
        title: title.trim(),
        company: company.trim(),
        source_url: sourceUrl.trim() || null,
        raw_description: rawDescription.trim(),
      });

      setStepMessage(
        "Step 2/2: Calculating Match Score & tailoring CV from your selected Master Profile..."
      );
      const tailored = await createTailoredApplication(
        job.id,
        selectedProfileId || null
      );
      setApplication(tailored);
      setEditedCv(tailored.tailored_cv);
      setEditedCoverLetter(tailored.cover_letter);
      setEditedStatus(tailored.status);
      setIsDirty(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to analyze and tailor CV."
      );
    } finally {
      setStepMessage(null);
    }
  };

  const persistCurrentEdits =
    async (): Promise<TailoredApplicationResponse | null> => {
      if (!application || !editedCv) return null;
      const updated = await updateTailoredApplication(application.id, {
        summary: editedCv.summary,
        skills: editedCv.skills,
        experiences: editedCv.experiences,
        projects: editedCv.projects,
        cover_letter: editedCoverLetter,
        status: editedStatus,
      });
      setApplication(updated);
      setEditedCv(updated.tailored_cv);
      setEditedCoverLetter(updated.cover_letter);
      setEditedStatus(updated.status);
      setIsDirty(false);
      return updated;
    };

  const handleSaveEdits = async () => {
    if (!application || !editedCv) return;
    setSaving(true);
    setErrorMsg(null);
    setSaveMsg(null);
    try {
      await persistCurrentEdits();
      setSaveMsg("Manual edits saved to MongoDB Atlas.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save edits."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!application || !editedCv) return;
    setDownloadingPdf(true);
    setErrorMsg(null);
    try {
      let targetApp = application;
      if (isDirty) {
        const saved = await persistCurrentEdits();
        if (saved) {
          targetApp = saved;
          setSaveMsg("Edits auto-saved before PDF export.");
        }
      }
      const filename =
        `${targetApp.tailored_cv.full_name}_${targetApp.company}_CV.pdf`.replace(
          /\s+/g,
          "_"
        );
      await downloadTailoredPdf(targetApp.id, filename);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to download PDF."
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopyCoverLetter = async () => {
    if (!editedCoverLetter) return;
    try {
      await navigator.clipboard.writeText(editedCoverLetter);
      setCopiedCover(true);
      setTimeout(() => setCopiedCover(false), 2000);
    } catch {
      setErrorMsg("Failed to copy cover letter to clipboard.");
    }
  };

  const handleDownloadCoverLetterPdf = async () => {
    if (!application || !editedCv) return;
    setDownloadingCoverPdf(true);
    setErrorMsg(null);
    try {
      let targetApp = application;
      if (isDirty) {
        const saved = await persistCurrentEdits();
        if (saved) {
          targetApp = saved;
          setSaveMsg("Edits auto-saved before PDF export.");
        }
      }
      const filename =
        `${targetApp.tailored_cv.full_name}_${targetApp.company}_Cover_Letter.pdf`.replace(
          /\s+/g,
          "_"
        );
      await downloadCoverLetterPdf(targetApp.id, filename);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to download cover letter PDF."
      );
    } finally {
      setDownloadingCoverPdf(false);
    }
  };

  const onMissingSkill = async (
    skillName: string,
    action: "add_to_profile" | "mark_as_learning"
  ) => {
    const targetProfileId =
      application?.profile_id || selectedProfileId || profiles[0]?.id;
    if (!targetProfileId) {
      setErrorMsg("No Master Profile selected.");
      return;
    }

    setErrorMsg(null);
    try {
      const res = await handleMissingSkillAction(targetProfileId, {
        skill_name: skillName,
        action,
        application_id: application?.id ?? null,
      });

      setProfiles((prev) =>
        prev.map((p) => (p.id === res.profile.id ? res.profile : p))
      );

      if (action === "add_to_profile" && res.added_skill && application && editedCv) {
        const lower = res.added_skill.name.trim().toLowerCase();
        const exists = editedCv.skills.some(
          (s) => s.name.trim().toLowerCase() === lower
        );
        if (!exists) {
          setEditedCv({
            ...editedCv,
            skills: [...editedCv.skills, res.added_skill],
          });
        }
        setApplication({
          ...application,
          match_analysis: {
            ...application.match_analysis,
            missing_required_skills:
              application.match_analysis.missing_required_skills.filter(
                (s) => s.trim().toLowerCase() !== lower
              ),
            matched_skills: application.match_analysis.matched_skills.some(
              (s) => s.trim().toLowerCase() === lower
            )
              ? application.match_analysis.matched_skills
              : [...application.match_analysis.matched_skills, res.added_skill.name],
          },
        });
        setSaveMsg(
          `Added "${res.added_skill.name}" (${res.added_skill.category || "Other"}) to "${res.profile.profile_name}" and current tailored CV.`
        );
      } else {
        setSaveMsg(
          `Saved "${skillName}" to Learning Skills on "${res.profile.profile_name}" (excluded from CV PDF).`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update skill."
      );
    }
  };

  const activeProfileObj = profiles.find(
    (p) => p.id === (application?.profile_id || selectedProfileId)
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">AI CV Tailor</h2>
          <p className="text-sm text-slate-500 mt-1">
            Paste a target job description to analyze requirements, calculate
            your Match Score, and tailor your CV strictly from your Master
            Profile.
          </p>
        </div>

        {(application || title || company || rawDescription) && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Job / Clear
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Job Input Form */}
      <form
        onSubmit={handleAnalyzeAndTailor}
        className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4"
      >
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 mb-1">
            <Layers className="w-3.5 h-3.5" />
            Select Master Profile Track
          </label>
          <select
            className={inputClass}
            value={selectedProfileId}
            onChange={(e) => setSelectedProfileId(e.target.value)}
          >
            {profiles.length === 0 ? (
              <option value="">No Master Profile saved yet</option>
            ) : (
              profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.profile_name}
                  {p.is_default ? " (Default)" : ""} — {p.full_name} (
                  {p.skills.length} skills, {p.projects.length} projects)
                </option>
              ))
            )}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Job Title *
            </label>
            <input
              required
              className={inputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Junior Python Backend Developer"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Company *
            </label>
            <input
              required
              className={inputClass}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. TechNova"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Job URL (optional)
            </label>
            <input
              className={inputClass}
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Job Description *
          </label>
          <textarea
            required
            minLength={20}
            rows={5}
            className={inputClass}
            value={rawDescription}
            onChange={(e) => setRawDescription(e.target.value)}
            placeholder="Paste the full job description (responsibilities, required & preferred skills)..."
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            {stepMessage && (
              <span className="inline-flex items-center gap-2 text-indigo-700 font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                {stepMessage}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={Boolean(stepMessage)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {stepMessage ? "Processing..." : "Analyze & Tailor CV"}
          </button>
        </div>
      </form>

      {/* Results: Match Analysis + Editor + Live Preview */}
      {application && editedCv && (
        <div className="space-y-6">
          <MatchAnalysisCard
            analysis={application.match_analysis}
            validationWarnings={application.validation_warnings}
            learningSkills={activeProfileObj?.learning_skills ?? []}
            onMissingSkillAction={onMissingSkill}
          />

          {/* Toolbar for Saving Manual Edits */}
          <div className="bg-white rounded-xl border border-slate-200 px-6 py-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-slate-900">
                {application.job_title} — {application.company}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-medium">
                <Layers className="w-3 h-3" />
                {application.profile_name || "Default Profile"}
              </span>
              <select
                value={editedStatus}
                onChange={(e) => {
                  setEditedStatus(
                    e.target.value as "draft" | "finalized" | "applied"
                  );
                  setIsDirty(true);
                  setSaveMsg(null);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                <option value="draft">Draft</option>
                <option value="finalized">Finalized</option>
                <option value="applied">Applied</option>
              </select>
              {isDirty && (
                <span className="text-xs text-amber-600 font-medium">
                  • Unsaved edits
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {saveMsg && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  {saveMsg}
                </span>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveEdits()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {downloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {downloadingPdf ? "Generating PDF..." : "Download PDF"}
              </button>
            </div>
          </div>

          {/* Side-by-Side Editor & Live ATS Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left: Manual Editor */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileEdit className="w-4 h-4 text-indigo-600" />
                <h3 className="font-semibold text-slate-900">
                  Tailored CV & Cover Letter Editor
                </h3>
              </div>

              {/* Summary */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tailored Professional Summary
                </label>
                <textarea
                  rows={3}
                  className={inputClass}
                  value={editedCv.summary}
                  onChange={(e) =>
                    updateCvField({ ...editedCv, summary: e.target.value })
                  }
                />
              </div>

              {/* Skills */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Selected Skills ({editedCv.skills.length})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {editedCv.skills.map((skill, idx) => (
                    <span
                      key={skill.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs"
                    >
                      {skill.name}
                      <button
                        type="button"
                        onClick={() =>
                          updateCvField({
                            ...editedCv,
                            skills: editedCv.skills.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove skill"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Experiences (static facts locked, bullets editable) */}
              {editedCv.experiences.length > 0 && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-slate-600">
                    Tailored Experience Bullets (Company & Dates locked to DB)
                  </label>
                  {editedCv.experiences.map((exp, idx) => (
                    <div
                      key={exp.source_id}
                      className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
                    >
                      <div className="text-xs font-semibold text-slate-800">
                        {exp.title} — {exp.company}{" "}
                        <span className="font-normal text-slate-400">
                          ({exp.start_date} – {exp.end_date || "Present"})
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={exp.tailored_bullets.join("\n")}
                        onChange={(e) => {
                          const updated = [...editedCv.experiences];
                          updated[idx] = {
                            ...exp,
                            tailored_bullets: e.target.value.split("\n"),
                          };
                          updateCvField({ ...editedCv, experiences: updated });
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Projects (static facts locked, bullets editable) */}
              {editedCv.projects.length > 0 && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-slate-600">
                    Tailored Project Bullets
                  </label>
                  {editedCv.projects.map((proj, idx) => (
                    <div
                      key={proj.source_id}
                      className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
                    >
                      <div className="text-xs font-semibold text-slate-800">
                        {proj.name}
                      </div>
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={proj.tailored_bullets.join("\n")}
                        onChange={(e) => {
                          const updated = [...editedCv.projects];
                          updated[idx] = {
                            ...proj,
                            tailored_bullets: e.target.value.split("\n"),
                          };
                          updateCvField({ ...editedCv, projects: updated });
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Cover Letter */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Tailored Cover Letter
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyCoverLetter()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedCover ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={downloadingCoverPdf}
                      onClick={() => void handleDownloadCoverLetterPdf()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 text-white text-xs font-medium hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                    >
                      {downloadingCoverPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Cover Letter PDF</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={8}
                  className={inputClass}
                  value={editedCoverLetter}
                  onChange={(e) => {
                    setEditedCoverLetter(e.target.value);
                    setIsDirty(true);
                    setSaveMsg(null);
                  }}
                />
              </div>
            </div>

            {/* Right: Live Single-Column ATS Preview */}
            <div className="space-y-3 lg:sticky lg:top-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Eye className="w-4 h-4 text-indigo-600" />
                  <span>Live ATS Preview (Classic One-Page)</span>
                </div>
                <span className="text-xs text-slate-400">
                  Edits auto-save on PDF download
                </span>
              </div>
              <CvPreview cv={editedCv} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
