export type NavSection = "dashboard" | "profile" | "tailor" | "history";

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  database: "connected" | "disconnected" | "error";
  database_error?: string;
}

export interface ProfileLinks {
  github: string;
  linkedin: string;
  portfolio: string;
}

export interface SkillItem {
  id: string;
  name: string;
  category: string;
  level: string;
}

export interface ExperienceItem {
  id: string;
  title: string;
  company: string;
  experience_type?: string;
  location: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  bullets: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  tech_stack: string[];
  url: string;
  description: string;
  bullets: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  field: string;
  institution: string;
  start_date: string;
  end_date: string;
  gpa: string;
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url: string;
}

export interface LanguageItem {
  name: string;
  proficiency: string;
}

export interface MasterProfile {
  profile_name: string;
  is_default?: boolean;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  links: ProfileLinks;
  skills: SkillItem[];
  learning_skills?: string[];
  experiences: ExperienceItem[];
  projects: ProjectItem[];
  education: EducationItem[];
  certifications: CertificationItem[];
  languages: LanguageItem[];
}

export interface MasterProfileResponse extends MasterProfile {
  id: string;
  is_default: boolean;
  learning_skills: string[];
  updated_at: string;
}

export interface MissingSkillActionResponse {
  profile: MasterProfileResponse;
  action: "add_to_profile" | "mark_as_learning";
  added_skill: SkillItem | null;
}

export interface CVDocumentMetadata {
  id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  sha256: string;
  extracted_text_length: number;
  uploaded_at: string;
}

export interface CVExtractionResponse {
  document: CVDocumentMetadata;
  extracted_profile: MasterProfile;
  warnings: string[];
}

export interface ParsedJobRequirements {
  required_skills: string[];
  preferred_skills: string[];
  keywords: string[];
  responsibilities: string[];
  experience_years: number | null;
}

export interface JobAnalyzeRequest {
  title: string;
  company: string;
  source_url?: string | null;
  raw_description: string;
}

export interface JobResponse {
  id: string;
  title: string;
  company: string;
  source_url?: string | null;
  raw_description: string;
  parsed_requirements: ParsedJobRequirements;
  created_at: string;
}

export interface ScoreBreakdown {
  required_skills_score: number;
  preferred_skills_score: number;
  experience_relevance_score: number;
}

export interface MatchAnalysis {
  overall_score: number;
  score_breakdown: ScoreBreakdown;
  matched_skills: string[];
  missing_required_skills: string[];
  possessed_preferred_skills: string[];
  strengths: string[];
  gaps: string[];
  disclaimer: string;
}

export interface TailoredExperience {
  source_id: string;
  title: string;
  company: string;
  experience_type: string;
  location: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  tailored_bullets: string[];
}

export interface TailoredProject {
  source_id: string;
  name: string;
  role: string;
  tech_stack: string[];
  url: string;
  description: string;
  tailored_bullets: string[];
}

export interface TailoredCV {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  links: ProfileLinks;
  summary: string;
  skills: SkillItem[];
  experiences: TailoredExperience[];
  projects: TailoredProject[];
  education: EducationItem[];
  certifications: CertificationItem[];
  languages: LanguageItem[];
}

export interface TailorUpdateRequest {
  summary?: string;
  skills?: SkillItem[];
  experiences?: TailoredExperience[];
  projects?: TailoredProject[];
  cover_letter?: string;
  status?: "draft" | "finalized" | "applied";
}

export interface TailoredApplicationResponse {
  id: string;
  profile_id: string;
  profile_name: string;
  job_id: string;
  job_title: string;
  company: string;
  match_analysis: MatchAnalysis;
  tailored_cv: TailoredCV;
  cover_letter: string;
  validation_warnings: string[];
  status: "draft" | "finalized" | "applied";
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  profile_exists: boolean;
  profiles_count?: number;
  profile_name: string;
  profile_track_name?: string;
  skills_count: number;
  experiences_count: number;
  projects_count: number;
  total_applications: number;
  average_match_score: number | null;
  recent_jobs: JobResponse[];
}
