import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  confirmCVProfile,
  extractCVProfile,
  getLatestCV,
  uploadCV,
} from "../../api/client";
import type {
  CVDocumentMetadata,
  MasterProfile,
  MasterProfileResponse,
} from "../../types";

interface CVUploadSectionProps {
  targetProfileId?: string | null;
  createAsNew?: boolean;
  suggestedTrackName?: string;
  onProfileConfirmed: (saved: MasterProfileResponse) => void;
}

type Stage = "idle" | "uploading" | "extracting" | "review" | "confirming";

export function CVUploadSection({
  targetProfileId,
  createAsNew = false,
  suggestedTrackName,
  onProfileConfirmed,
}: CVUploadSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [latestCV, setLatestCV] = useState<CVDocumentMetadata | null>(null);
  const [activeDoc, setActiveDoc] = useState<CVDocumentMetadata | null>(null);
  const [draftProfile, setDraftProfile] = useState<MasterProfile | null>(null);

  useEffect(() => {
    void getLatestCV()
      .then((meta) => setLatestCV(meta))
      .catch(() => {
        /* ignore initial metadata fetch errors */
      });
  }, []);

  const processFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".docx")) {
      setError("Unsupported file format. Please upload a PDF or DOCX file.");
      return;
    }

    setError(null);
    setWarnings([]);
    setDraftProfile(null);

    try {
      setStage("uploading");
      const uploadedMeta = await uploadCV(file);
      setLatestCV(uploadedMeta);
      setActiveDoc(uploadedMeta);

      setStage("extracting");
      const extraction = await extractCVProfile(uploadedMeta.id);
      const extracted = extraction.extracted_profile;
      if (suggestedTrackName && suggestedTrackName.trim()) {
        extracted.profile_name = suggestedTrackName.trim();
      }
      setDraftProfile(extracted);
      setWarnings(extraction.warnings);
      setStage("review");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process CV document."
      );
      setStage("idle");
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = "";
  };

  const handleConfirm = async () => {
    if (!activeDoc || !draftProfile) return;
    setError(null);
    setStage("confirming");
    try {
      const saved = await confirmCVProfile(activeDoc.id, draftProfile, {
        profileId: targetProfileId,
        createAsNew,
      });
      onProfileConfirmed(saved);
      setDraftProfile(null);
      setWarnings([]);
      setStage("idle");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save confirmed profile."
      );
      setStage("review");
    }
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">
              Import from Original CV (PDF / DOCX)
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Upload your CV to automatically extract your profile. Your original
            document is preserved unchanged.
          </p>
        </div>

        {latestCV && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Preserved: <strong>{latestCV.original_filename}</strong> (
              {Math.max(1, Math.round(latestCV.file_size_bytes / 1024))} KB)
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-600 hover:text-red-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {stage !== "review" && stage !== "confirming" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
            dragActive
              ? "border-indigo-500 bg-indigo-50/50"
              : "border-slate-300 bg-slate-50/50 hover:border-slate-400"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={handleFileChange}
          />

          {stage === "uploading" || stage === "extracting" ? (
            <div className="flex flex-col items-center gap-2 text-indigo-700">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-sm font-medium">
                {stage === "uploading"
                  ? "Uploading CV & extracting document text..."
                  : "Analyzing CV with Gemini AI (grounded extraction)..."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Drag and drop your CV here, or{" "}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                  >
                    browse file
                  </button>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Supported formats: PDF, DOCX (max 10 MB)
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {(stage === "review" || stage === "confirming") && draftProfile && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold text-slate-900">
                Review Extracted Profile
              </h4>
              <p className="text-xs text-slate-500">
                Verify the extracted details below before saving to your Master
                Profile.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={stage === "confirming"}
                onClick={() => {
                  setDraftProfile(null);
                  setStage("idle");
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={stage === "confirming"}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {stage === "confirming" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Confirm & Save Profile
              </button>
            </div>
          </div>

          {warnings.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
              {warnings.map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-lg border border-slate-200">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-indigo-700 mb-1">
                Profile Track Name *
              </label>
              <input
                className="w-full rounded-md border border-indigo-200 bg-indigo-50/30 px-2.5 py-1.5 text-sm font-medium"
                value={draftProfile.profile_name}
                onChange={(e) =>
                  setDraftProfile({
                    ...draftProfile,
                    profile_name: e.target.value,
                  })
                }
                placeholder="e.g. Software Engineer / Full Stack or Data Analyst"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Full Name
              </label>
              <input
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
                value={draftProfile.full_name}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, full_name: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Headline
              </label>
              <input
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
                value={draftProfile.headline}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, headline: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Email
              </label>
              <input
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
                value={draftProfile.email}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, email: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Location
              </label>
              <input
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
                value={draftProfile.location}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, location: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Summary
              </label>
              <textarea
                rows={2}
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
                value={draftProfile.summary}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, summary: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2">
              <p className="font-semibold text-slate-800">
                Skills ({draftProfile.skills.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {draftProfile.skills.map((s, idx) => (
                  <span
                    key={s.id || idx}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700"
                  >
                    {s.name}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftProfile({
                          ...draftProfile,
                          skills: draftProfile.skills.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2">
              <p className="font-semibold text-slate-800">
                Experience & Training ({draftProfile.experiences.length})
              </p>
              <ul className="space-y-1.5 text-slate-600">
                {draftProfile.experiences.map((exp, idx) => (
                  <li key={exp.id || idx} className="flex justify-between gap-2">
                    <span>
                      <strong>{exp.title}</strong> — {exp.company}
                      {exp.experience_type === "cooperative_training" && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px]">
                          Co-op
                        </span>
                      )}
                    </span>
                    <span className="text-slate-400 shrink-0">
                      {exp.start_date} – {exp.end_date || "Present"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-1.5">
              <p className="font-semibold text-slate-800">
                Projects ({draftProfile.projects.length})
              </p>
              <ul className="space-y-1 text-slate-600">
                {draftProfile.projects.map((p, idx) => (
                  <li key={p.id || idx}>
                    <strong>{p.name}</strong>
                    {p.tech_stack.length > 0 && (
                      <span className="text-slate-400">
                        {" "}
                        ({p.tech_stack.join(", ")})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-1.5">
              <p className="font-semibold text-slate-800">
                Education ({draftProfile.education.length}) • Certifications (
                {draftProfile.certifications.length}) • Languages (
                {draftProfile.languages.length})
              </p>
              <ul className="space-y-1 text-slate-600">
                {draftProfile.education.map((e, idx) => (
                  <li key={e.id || idx}>
                    {e.degree} {e.field ? `in ${e.field}` : ""} — {e.institution}
                  </li>
                ))}
                {draftProfile.certifications.map((c, idx) => (
                  <li key={c.id || idx} className="text-slate-500">
                    Cert: {c.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
