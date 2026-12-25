import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Layers,
  Plus,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import {
  createProfile,
  deleteProfile,
  listProfiles,
  setDefaultProfile,
  updateProfileById,
} from "../api/client";
import { CVUploadSection } from "../components/profile/CVUploadSection";
import { ProfileSectionCard } from "../components/profile/ProfileSectionCard";
import type { MasterProfile, MasterProfileResponse } from "../types";

const EMPTY_PROFILE: MasterProfile = {
  profile_name: "Default Profile",
  is_default: false,
  full_name: "",
  email: "",
  phone: "",
  location: "",
  headline: "",
  summary: "",
  links: { github: "", linkedin: "", portfolio: "" },
  skills: [],
  learning_skills: [],
  experiences: [],
  projects: [],
  education: [],
  certifications: [],
  languages: [],
};

const inputClass =
  "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent";

export function ProfilePage() {
  const [profiles, setProfiles] = useState<MasterProfileResponse[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null
  );
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [profile, setProfile] = useState<MasterProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const syncProfilesList = async (preferredId?: string | null) => {
    const all = await listProfiles();
    setProfiles(all);
    if (all.length === 0) {
      setSelectedProfileId(null);
      setIsCreatingNew(true);
      setProfile(EMPTY_PROFILE);
      setLastUpdated(null);
      return;
    }

    const target =
      (preferredId ? all.find((p) => p.id === preferredId) : undefined) ??
      all.find((p) => p.is_default) ??
      all[0];

    setSelectedProfileId(target.id);
    setIsCreatingNew(false);
    setProfile(target);
    setLastUpdated(target.updated_at);
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        await syncProfilesList();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load profiles"
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleSelectTrack = (item: MasterProfileResponse) => {
    setSelectedProfileId(item.id);
    setIsCreatingNew(false);
    setProfile(item);
    setLastUpdated(item.updated_at);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleStartNewTrack = () => {
    setIsCreatingNew(true);
    setSelectedProfileId(null);
    setProfile({
      ...EMPTY_PROFILE,
      profile_name: `Track ${profiles.length + 1}`,
      is_default: profiles.length === 0,
    });
    setLastUpdated(null);
    setStatusMsg(
      "Creating a new profile track. Upload a CV or fill in details below and click Save."
    );
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const saved =
        isCreatingNew || !selectedProfileId
          ? await createProfile(profile)
          : await updateProfileById(selectedProfileId, profile);

      await syncProfilesList(saved.id);
      setStatusMsg(
        `Profile track "${saved.profile_name}" saved to MongoDB Atlas.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async () => {
    if (!selectedProfileId) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await setDefaultProfile(selectedProfileId);
      await syncProfilesList(updated.id);
      setStatusMsg(`"${updated.profile_name}" is now your default profile.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to set default profile"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!selectedProfileId) return;
    if (
      !window.confirm(
        `Delete profile track "${profile.profile_name}"? This cannot be undone.`
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteProfile(selectedProfileId);
      await syncProfilesList();
      setStatusMsg("Profile track deleted.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete profile"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto text-sm text-slate-500">
        Loading Master Profiles...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Master Profile</h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage multiple career tracks (e.g. Full-Stack, Data Analyst) as
            grounded sources of truth.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs text-slate-400">
              Updated: {new Date(lastUpdated).toLocaleString()}
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving
              ? "Saving..."
              : isCreatingNew
              ? "Create Profile"
              : "Save Profile"}
          </button>
        </div>
      </div>

      {/* Multi-Profile Track Switcher Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
              <Layers className="w-4 h-4 text-indigo-600" />
              Tracks:
            </span>
            {profiles.map((item) => {
              const active = !isCreatingNew && item.id === selectedProfileId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTrack(item)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {item.is_default && (
                    <Star
                      className={`w-3.5 h-3.5 ${
                        active ? "text-amber-300 fill-amber-300" : "text-amber-500 fill-amber-500"
                      }`}
                    />
                  )}
                  <span>{item.profile_name}</span>
                </button>
              );
            })}
            {isCreatingNew && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                New Track (Unsaved)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartNewTrack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Profile
          </button>
        </div>

        {/* Active Track Name + Default / Delete controls */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Profile Track Name *
            </label>
            <input
              required
              className={inputClass}
              value={profile.profile_name}
              onChange={(e) =>
                setProfile({ ...profile, profile_name: e.target.value })
              }
              placeholder="e.g. Software Engineer / Full Stack"
            />
          </div>

          {!isCreatingNew && selectedProfileId && (
            <div className="flex items-center gap-2">
              {!profile.is_default && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSetDefault()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  Set as Default
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteProfile()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Profile
              </button>
            </div>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <CVUploadSection
        targetProfileId={isCreatingNew ? null : selectedProfileId}
        createAsNew={isCreatingNew}
        suggestedTrackName={
          isCreatingNew ? profile.profile_name : undefined
        }
        onProfileConfirmed={(saved) => {
          void syncProfilesList(saved.id);
          setStatusMsg(
            `Extracted CV confirmed and saved to track "${saved.profile_name}".`
          );
          setErrorMsg(null);
        }}
      />

      {/* Basic Info & Links */}
      <ProfileSectionCard title="Basic Information & Links">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Full Name *
            </label>
            <input
              required
              className={inputClass}
              value={profile.full_name}
              onChange={(e) =>
                setProfile({ ...profile, full_name: e.target.value })
              }
              placeholder="e.g. Ahmed Al-Mansoor"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Headline
            </label>
            <input
              className={inputClass}
              value={profile.headline}
              onChange={(e) =>
                setProfile({ ...profile, headline: e.target.value })
              }
              placeholder="e.g. Full-Stack Software Engineer"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Email
            </label>
            <input
              type="email"
              className={inputClass}
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Phone
            </label>
            <input
              className={inputClass}
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Location
            </label>
            <input
              className={inputClass}
              value={profile.location}
              onChange={(e) =>
                setProfile({ ...profile, location: e.target.value })
              }
              placeholder="e.g. Riyadh, Saudi Arabia"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              GitHub URL
            </label>
            <input
              className={inputClass}
              value={profile.links.github}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  links: { ...profile.links, github: e.target.value },
                })
              }
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              LinkedIn URL
            </label>
            <input
              className={inputClass}
              value={profile.links.linkedin}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  links: { ...profile.links, linkedin: e.target.value },
                })
              }
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Portfolio URL
            </label>
            <input
              className={inputClass}
              value={profile.links.portfolio}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  links: { ...profile.links, portfolio: e.target.value },
                })
              }
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Professional Summary
          </label>
          <textarea
            rows={3}
            className={inputClass}
            value={profile.summary}
            onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
            placeholder="Brief overview of your experience and strengths..."
          />
        </div>
      </ProfileSectionCard>

      {/* Skills */}
      <ProfileSectionCard
        title="Skills"
        description="Each skill gets a unique ID for grounded AI tailoring."
        addLabel="Add Skill"
        onAdd={() =>
          setProfile({
            ...profile,
            skills: [
              ...profile.skills,
              { id: "", name: "", category: "", level: "" },
            ],
          })
        }
      >
        {profile.skills.length === 0 && (
          <p className="text-xs text-slate-400">No skills added yet.</p>
        )}
        <div className="space-y-3">
          {profile.skills.map((skill, idx) => (
            <div
              key={skill.id || `skill-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <input
                required
                className={`${inputClass} sm:col-span-5`}
                placeholder="Skill name (e.g. FastAPI)"
                value={skill.name}
                onChange={(e) => {
                  const updated = [...profile.skills];
                  updated[idx] = { ...skill, name: e.target.value };
                  setProfile({ ...profile, skills: updated });
                }}
              />
              <input
                className={`${inputClass} sm:col-span-4`}
                placeholder="Category (e.g. Backend)"
                value={skill.category}
                onChange={(e) => {
                  const updated = [...profile.skills];
                  updated[idx] = { ...skill, category: e.target.value };
                  setProfile({ ...profile, skills: updated });
                }}
              />
              <input
                className={`${inputClass} sm:col-span-2`}
                placeholder="Level"
                value={skill.level}
                onChange={(e) => {
                  const updated = [...profile.skills];
                  updated[idx] = { ...skill, level: e.target.value };
                  setProfile({ ...profile, skills: updated });
                }}
              />
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    skills: profile.skills.filter((_, i) => i !== idx),
                  })
                }
                className="p-2 text-slate-400 hover:text-red-600 sm:col-span-1 justify-self-end cursor-pointer"
                title="Remove skill"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </ProfileSectionCard>

      {/* Experiences */}
      <ProfileSectionCard
        title="Work Experience"
        addLabel="Add Experience"
        onAdd={() =>
          setProfile({
            ...profile,
            experiences: [
              ...profile.experiences,
              {
                id: "",
                title: "",
                company: "",
                location: "",
                start_date: "",
                end_date: "",
                is_current: false,
                bullets: [],
              },
            ],
          })
        }
      >
        {profile.experiences.length === 0 && (
          <p className="text-xs text-slate-400">No experiences added yet.</p>
        )}
        <div className="space-y-4">
          {profile.experiences.map((exp, idx) => (
            <div
              key={exp.id || `exp-${idx}`}
              className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-500">
                  Experience #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      experiences: profile.experiences.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  className={inputClass}
                  placeholder="Job Title *"
                  value={exp.title}
                  onChange={(e) => {
                    const updated = [...profile.experiences];
                    updated[idx] = { ...exp, title: e.target.value };
                    setProfile({ ...profile, experiences: updated });
                  }}
                />
                <input
                  required
                  className={inputClass}
                  placeholder="Company *"
                  value={exp.company}
                  onChange={(e) => {
                    const updated = [...profile.experiences];
                    updated[idx] = { ...exp, company: e.target.value };
                    setProfile({ ...profile, experiences: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Location"
                  value={exp.location}
                  onChange={(e) => {
                    const updated = [...profile.experiences];
                    updated[idx] = { ...exp, location: e.target.value };
                    setProfile({ ...profile, experiences: updated });
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className={inputClass}
                    placeholder="Start (e.g. 2023-01)"
                    value={exp.start_date}
                    onChange={(e) => {
                      const updated = [...profile.experiences];
                      updated[idx] = { ...exp, start_date: e.target.value };
                      setProfile({ ...profile, experiences: updated });
                    }}
                  />
                  <input
                    className={inputClass}
                    placeholder="End (or Present)"
                    value={exp.end_date}
                    disabled={exp.is_current}
                    onChange={(e) => {
                      const updated = [...profile.experiences];
                      updated[idx] = { ...exp, end_date: e.target.value };
                      setProfile({ ...profile, experiences: updated });
                    }}
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={exp.is_current}
                  onChange={(e) => {
                    const updated = [...profile.experiences];
                    updated[idx] = {
                      ...exp,
                      is_current: e.target.checked,
                      end_date: e.target.checked ? "Present" : "",
                    };
                    setProfile({ ...profile, experiences: updated });
                  }}
                />
                Currently working here
              </label>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Achievements / Bullet Points (one per line)
                </label>
                <textarea
                  rows={3}
                  className={inputClass}
                  value={exp.bullets.join("\n")}
                  onChange={(e) => {
                    const updated = [...profile.experiences];
                    updated[idx] = {
                      ...exp,
                      bullets: e.target.value.split("\n"),
                    };
                    setProfile({ ...profile, experiences: updated });
                  }}
                  placeholder="Built REST APIs serving 10k requests/day..."
                />
              </div>
            </div>
          ))}
        </div>
      </ProfileSectionCard>

      {/* Projects */}
      <ProfileSectionCard
        title="Projects"
        addLabel="Add Project"
        onAdd={() =>
          setProfile({
            ...profile,
            projects: [
              ...profile.projects,
              {
                id: "",
                name: "",
                role: "",
                tech_stack: [],
                url: "",
                description: "",
                bullets: [],
              },
            ],
          })
        }
      >
        {profile.projects.length === 0 && (
          <p className="text-xs text-slate-400">No projects added yet.</p>
        )}
        <div className="space-y-4">
          {profile.projects.map((proj, idx) => (
            <div
              key={proj.id || `proj-${idx}`}
              className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-500">
                  Project #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      projects: profile.projects.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  className={inputClass}
                  placeholder="Project Name *"
                  value={proj.name}
                  onChange={(e) => {
                    const updated = [...profile.projects];
                    updated[idx] = { ...proj, name: e.target.value };
                    setProfile({ ...profile, projects: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Your Role"
                  value={proj.role}
                  onChange={(e) => {
                    const updated = [...profile.projects];
                    updated[idx] = { ...proj, role: e.target.value };
                    setProfile({ ...profile, projects: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Tech Stack (comma-separated, e.g. React, FastAPI)"
                  value={proj.tech_stack.join(", ")}
                  onChange={(e) => {
                    const updated = [...profile.projects];
                    updated[idx] = {
                      ...proj,
                      tech_stack: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    };
                    setProfile({ ...profile, projects: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Project URL / GitHub"
                  value={proj.url}
                  onChange={(e) => {
                    const updated = [...profile.projects];
                    updated[idx] = { ...proj, url: e.target.value };
                    setProfile({ ...profile, projects: updated });
                  }}
                />
              </div>
              <textarea
                rows={2}
                className={inputClass}
                placeholder="Short description"
                value={proj.description}
                onChange={(e) => {
                  const updated = [...profile.projects];
                  updated[idx] = { ...proj, description: e.target.value };
                  setProfile({ ...profile, projects: updated });
                }}
              />
              <textarea
                rows={3}
                className={inputClass}
                placeholder="Project highlights / bullet points (one per line)"
                value={proj.bullets.join("\n")}
                onChange={(e) => {
                  const updated = [...profile.projects];
                  updated[idx] = {
                    ...proj,
                    bullets: e.target.value.split("\n"),
                  };
                  setProfile({ ...profile, projects: updated });
                }}
              />
            </div>
          ))}
        </div>
      </ProfileSectionCard>

      {/* Education */}
      <ProfileSectionCard
        title="Education"
        addLabel="Add Education"
        onAdd={() =>
          setProfile({
            ...profile,
            education: [
              ...profile.education,
              {
                id: "",
                degree: "",
                field: "",
                institution: "",
                start_date: "",
                end_date: "",
                gpa: "",
              },
            ],
          })
        }
      >
        {profile.education.length === 0 && (
          <p className="text-xs text-slate-400">No education added yet.</p>
        )}
        <div className="space-y-3">
          {profile.education.map((edu, idx) => (
            <div
              key={edu.id || `edu-${idx}`}
              className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-500">
                  Education #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      education: profile.education.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  className={inputClass}
                  placeholder="Degree * (e.g. B.Sc.)"
                  value={edu.degree}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[idx] = { ...edu, degree: e.target.value };
                    setProfile({ ...profile, education: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Field of Study (e.g. Computer Science)"
                  value={edu.field}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[idx] = { ...edu, field: e.target.value };
                    setProfile({ ...profile, education: updated });
                  }}
                />
                <input
                  required
                  className={inputClass}
                  placeholder="Institution *"
                  value={edu.institution}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[idx] = { ...edu, institution: e.target.value };
                    setProfile({ ...profile, education: updated });
                  }}
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    className={inputClass}
                    placeholder="Start"
                    value={edu.start_date}
                    onChange={(e) => {
                      const updated = [...profile.education];
                      updated[idx] = { ...edu, start_date: e.target.value };
                      setProfile({ ...profile, education: updated });
                    }}
                  />
                  <input
                    className={inputClass}
                    placeholder="End"
                    value={edu.end_date}
                    onChange={(e) => {
                      const updated = [...profile.education];
                      updated[idx] = { ...edu, end_date: e.target.value };
                      setProfile({ ...profile, education: updated });
                    }}
                  />
                  <input
                    className={inputClass}
                    placeholder="GPA"
                    value={edu.gpa}
                    onChange={(e) => {
                      const updated = [...profile.education];
                      updated[idx] = { ...edu, gpa: e.target.value };
                      setProfile({ ...profile, education: updated });
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </ProfileSectionCard>

      {/* Certifications & Languages */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <ProfileSectionCard
          title="Certifications"
          addLabel="Add"
          onAdd={() =>
            setProfile({
              ...profile,
              certifications: [
                ...profile.certifications,
                { id: "", name: "", issuer: "", date: "", url: "" },
              ],
            })
          }
        >
          {profile.certifications.length === 0 && (
            <p className="text-xs text-slate-400">No certifications added.</p>
          )}
          <div className="space-y-3">
            {profile.certifications.map((cert, idx) => (
              <div
                key={cert.id || `cert-${idx}`}
                className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
              >
                <div className="flex gap-2">
                  <input
                    required
                    className={inputClass}
                    placeholder="Certification Name *"
                    value={cert.name}
                    onChange={(e) => {
                      const updated = [...profile.certifications];
                      updated[idx] = { ...cert, name: e.target.value };
                      setProfile({ ...profile, certifications: updated });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProfile({
                        ...profile,
                        certifications: profile.certifications.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className={inputClass}
                    placeholder="Issuer"
                    value={cert.issuer}
                    onChange={(e) => {
                      const updated = [...profile.certifications];
                      updated[idx] = { ...cert, issuer: e.target.value };
                      setProfile({ ...profile, certifications: updated });
                    }}
                  />
                  <input
                    className={inputClass}
                    placeholder="Date"
                    value={cert.date}
                    onChange={(e) => {
                      const updated = [...profile.certifications];
                      updated[idx] = { ...cert, date: e.target.value };
                      setProfile({ ...profile, certifications: updated });
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ProfileSectionCard>

        <ProfileSectionCard
          title="Languages"
          addLabel="Add"
          onAdd={() =>
            setProfile({
              ...profile,
              languages: [...profile.languages, { name: "", proficiency: "" }],
            })
          }
        >
          {profile.languages.length === 0 && (
            <p className="text-xs text-slate-400">No languages added.</p>
          )}
          <div className="space-y-2">
            {profile.languages.map((lang, idx) => (
              <div key={`lang-${idx}`} className="flex gap-2 items-center">
                <input
                  required
                  className={inputClass}
                  placeholder="Language (e.g. Arabic)"
                  value={lang.name}
                  onChange={(e) => {
                    const updated = [...profile.languages];
                    updated[idx] = { ...lang, name: e.target.value };
                    setProfile({ ...profile, languages: updated });
                  }}
                />
                <input
                  className={inputClass}
                  placeholder="Proficiency (e.g. Native)"
                  value={lang.proficiency}
                  onChange={(e) => {
                    const updated = [...profile.languages];
                    updated[idx] = { ...lang, proficiency: e.target.value };
                    setProfile({ ...profile, languages: updated });
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      languages: profile.languages.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </ProfileSectionCard>
      </div>

      {/* Learning Skills (Personal roadmap — excluded from CV PDF) */}
      <ProfileSectionCard
        title="Learning Roadmap Skills (Excluded from CV)"
        description="Skills you marked as 'Learning' during job matching. Kept for personal tracking and never added to your exported CV PDF."
      >
        {(!profile.learning_skills || profile.learning_skills.length === 0) ? (
          <p className="text-xs text-slate-400">
            No learning skills saved yet. You can mark missing required skills as
            "Learning" in AI CV Tailor.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.learning_skills.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-600" />
                {item}
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      learning_skills: (profile.learning_skills ?? []).filter(
                        (_, i) => i !== idx
                      ),
                    })
                  }
                  className="text-amber-600 hover:text-red-600 cursor-pointer"
                  title="Remove from learning list"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </ProfileSectionCard>
    </form>
  );
}
