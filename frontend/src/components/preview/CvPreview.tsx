import type { SkillItem, TailoredCV } from "../../types";

interface CvPreviewProps {
  cv: TailoredCV;
}

const SKILL_CATEGORY_RULES: { category: string; keywords: string[] }[] = [
  {
    category: "Programming Languages",
    keywords: [
      "python", "javascript", "typescript", "java", "c++", "c#", "go",
      "rust", "sql", "html", "css", "bash", "php", "kotlin", "swift", "dart",
    ],
  },
  {
    category: "Frontend",
    keywords: [
      "react", "next.js", "nextjs", "vue", "angular", "vite", "tailwind",
      "tailwindcss", "bootstrap", "redux", "html5", "css3", "sass", "framer",
    ],
  },
  {
    category: "Backend & APIs",
    keywords: [
      "fastapi", "django", "flask", "node", "node.js", "express", "nestjs",
      "spring", "rest", "restful", "graphql", "uvicorn", "pydantic", "jwt", "oauth",
    ],
  },
  {
    category: "Databases",
    keywords: [
      "mongodb", "postgresql", "postgres", "mysql", "sqlite", "redis",
      "firebase", "supabase", "prisma", "mongoose", "sql server",
    ],
  },
  {
    category: "Tools & DevOps",
    keywords: [
      "git", "github", "docker", "kubernetes", "linux", "aws", "gcp",
      "azure", "ci/cd", "nginx", "postman", "jira", "playwright", "pytest",
    ],
  },
  {
    category: "Data Analysis",
    keywords: [
      "pandas", "numpy", "matplotlib", "seaborn", "power bi", "tableau",
      "excel", "scikit-learn", "scipy", "jupyter",
    ],
  },
  {
    category: "AI & Computer Vision",
    keywords: [
      "opencv", "yolo", "tensorflow", "pytorch", "keras", "gemini",
      "llm", "nlp", "computer vision", "machine learning", "deep learning",
      "mediapipe", "hugging face",
    ],
  },
];

function matchesKeyword(skillLower: string, kw: string): boolean {
  if (skillLower === kw) return true;
  if (kw.length < 3) return false;
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(skillLower);
}

function inferSkillCategory(skill: SkillItem): string {
  const explicit = (skill.category || "").trim();
  if (explicit && explicit.toLowerCase() !== "other") {
    return explicit;
  }
  const lowered = skill.name.trim().toLowerCase();
  for (const rule of SKILL_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => matchesKeyword(lowered, kw))) {
      return rule.category;
    }
  }
  return "Other";
}

function groupSkillsByCategory(
  skills: SkillItem[]
): { category: string; items: string[] }[] {
  const grouped = new Map<string, string[]>();
  for (const skill of skills) {
    const cat = inferSkillCategory(skill);
    const existing = grouped.get(cat) ?? [];
    existing.push(skill.name);
    grouped.set(cat, existing);
  }

  const orderedKnown = SKILL_CATEGORY_RULES.map((r) => r.category);
  const result: { category: string; items: string[] }[] = [];

  for (const cat of orderedKnown) {
    const items = grouped.get(cat);
    if (items) {
      result.push({ category: cat, items });
      grouped.delete(cat);
    }
  }
  const otherItems = grouped.get("Other");
  grouped.delete("Other");
  for (const [cat, items] of grouped.entries()) {
    result.push({ category: cat, items });
  }
  if (otherItems) {
    result.push({ category: "Other", items: otherItems });
  }
  return result;
}

function normalizeUrl(url: string): string {
  const cleaned = (url || "").trim();
  if (!cleaned) return "";
  if (
    cleaned.startsWith("http://") ||
    cleaned.startsWith("https://") ||
    cleaned.startsWith("mailto:")
  ) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

function dedupeLocation(company: string, location: string): string {
  const loc = (location || "").trim();
  if (!loc) return "";
  if ((company || "").toLowerCase().includes(loc.toLowerCase())) {
    return "";
  }
  return loc;
}

function dedupeField(degree: string, field: string): string {
  const fld = (field || "").trim();
  if (!fld) return "";
  if ((degree || "").toLowerCase().includes(fld.toLowerCase())) {
    return "";
  }
  return fld;
}

export function CvPreview({ cv }: CvPreviewProps) {
  const contactItems: { label: string; href: string }[] = [];
  if (cv.email) {
    contactItems.push({ label: cv.email, href: `mailto:${cv.email.trim()}` });
  }
  if (cv.phone) {
    contactItems.push({ label: cv.phone, href: "" });
  }
  if (cv.location) {
    contactItems.push({ label: cv.location, href: "" });
  }
  if (cv.links.github) {
    contactItems.push({
      label: "GitHub",
      href: normalizeUrl(cv.links.github),
    });
  }
  if (cv.links.linkedin) {
    contactItems.push({
      label: "LinkedIn",
      href: normalizeUrl(cv.links.linkedin),
    });
  }
  if (cv.links.portfolio) {
    contactItems.push({
      label: "Portfolio",
      href: normalizeUrl(cv.links.portfolio),
    });
  }

  const groupedSkills = groupSkillsByCategory(cv.skills);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs px-8 py-7 text-slate-950 font-sans text-[12px] leading-snug space-y-4">
      {/* Centered Header */}
      <header className="text-center space-y-1 pb-2">
        <h1 className="text-xl font-bold tracking-tight text-slate-950 uppercase">
          {cv.full_name}
        </h1>
        {cv.headline && (
          <p className="text-[12px] font-medium text-slate-800">{cv.headline}</p>
        )}
        {contactItems.length > 0 && (
          <p className="text-[11px] text-slate-700 break-words">
            {contactItems.map((item, idx) => (
              <span key={idx}>
                {item.href ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 underline hover:text-blue-900"
                  >
                    {item.label}
                  </a>
                ) : (
                  <span>{item.label}</span>
                )}
                {idx < contactItems.length - 1 ? "  |  " : ""}
              </span>
            ))}
          </p>
        )}
      </header>

      {/* 1. PROFESSIONAL SUMMARY */}
      {cv.summary && (
        <section className="space-y-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Professional Summary
          </h2>
          <p className="text-[11.5px] text-slate-800 whitespace-pre-line">
            {cv.summary}
          </p>
        </section>
      )}

      {/* 2. TECHNICAL SKILLS */}
      {groupedSkills.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Technical Skills
          </h2>
          <div className="space-y-0.5 text-[11.5px] text-slate-800">
            {groupedSkills.map((group) => (
              <p key={group.category}>
                <strong className="font-semibold text-slate-950">
                  {group.category}:{" "}
                </strong>
                <span>{group.items.join(", ")}</span>
              </p>
            ))}
          </div>
        </section>
      )}

      {/* 3. PROJECTS */}
      {cv.projects.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Projects
          </h2>
          <div className="space-y-2">
            {cv.projects.map((proj) => (
              <div key={proj.source_id} className="space-y-0.5">
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-bold text-slate-950 text-[12px]">
                    {proj.name}
                    {proj.role ? ` — ${proj.role}` : ""}
                  </span>
                </div>
                {proj.tech_stack.length > 0 && (
                  <p className="text-[11px] italic text-slate-700">
                    Tech: {proj.tech_stack.join(", ")}
                  </p>
                )}
                {proj.url && (
                  <p className="text-[11px] break-all">
                    <a
                      href={normalizeUrl(proj.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline hover:text-blue-900"
                    >
                      {proj.url}
                    </a>
                  </p>
                )}
                {proj.description && (
                  <p className="text-[11.5px] text-slate-800">
                    {proj.description}
                  </p>
                )}
                {proj.tailored_bullets.length > 0 && (
                  <ul className="list-disc list-outside ml-4 space-y-0.5 text-[11.5px] text-slate-800">
                    {proj.tailored_bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. TRAINING EXPERIENCE */}
      {cv.experiences.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Training Experience
          </h2>
          <div className="space-y-2">
            {cv.experiences.map((exp) => {
              const cleanLoc = dedupeLocation(exp.company, exp.location);
              return (
                <div key={exp.source_id} className="space-y-0.5">
                  <div className="flex justify-between items-baseline gap-2">
                    <div>
                      <span className="font-bold text-slate-950 text-[12px]">
                        {exp.title}
                      </span>
                      <span className="text-[11.5px] text-slate-800">
                        {" "}
                        — {exp.company}
                        {cleanLoc ? `, ${cleanLoc}` : ""}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-700 shrink-0">
                      {[
                        exp.start_date,
                        exp.end_date || (exp.is_current ? "Present" : ""),
                      ]
                        .filter(Boolean)
                        .join(" – ")}
                    </span>
                  </div>
                  {exp.tailored_bullets.length > 0 && (
                    <ul className="list-disc list-outside ml-4 space-y-0.5 text-[11.5px] text-slate-800">
                      {exp.tailored_bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. EDUCATION */}
      {cv.education.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Education
          </h2>
          {cv.education.map((edu) => {
            const cleanField = dedupeField(edu.degree, edu.field);
            return (
              <div
                key={edu.id}
                className="flex justify-between items-baseline gap-2 text-[11.5px]"
              >
                <div>
                  <span className="font-bold text-slate-950">
                    {edu.degree}
                    {cleanField ? ` in ${cleanField}` : ""}
                  </span>
                  <span className="text-slate-800"> — {edu.institution}</span>
                  {edu.gpa && (
                    <span className="text-slate-700"> (GPA: {edu.gpa})</span>
                  )}
                </div>
                <span className="text-[11px] text-slate-700 shrink-0">
                  {[edu.start_date, edu.end_date].filter(Boolean).join(" – ")}
                </span>
              </div>
            );
          })}
        </section>
      )}

      {/* 6. CERTIFICATIONS */}
      {cv.certifications.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Certifications
          </h2>
          <ul className="list-disc list-outside ml-4 space-y-0.5 text-[11.5px] text-slate-800">
            {cv.certifications.map((cert) => (
              <li key={cert.id}>
                <span className="font-semibold">{cert.name}</span>
                {cert.issuer ? ` — ${cert.issuer}` : ""}
                {cert.date ? ` (${cert.date})` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 7. LANGUAGES */}
      {cv.languages.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-950 border-b border-slate-900 pb-0.5">
            Languages
          </h2>
          <p className="text-[11.5px] text-slate-800">
            {cv.languages
              .map((l) =>
                l.proficiency ? `${l.name} (${l.proficiency})` : l.name
              )
              .join("  •  ")}
          </p>
        </section>
      )}
    </div>
  );
}
