import type {
  CVDocumentMetadata,
  CVExtractionResponse,
  DashboardSummary,
  HealthResponse,
  JobAnalyzeRequest,
  JobResponse,
  MasterProfile,
  MasterProfileResponse,
  MissingSkillActionResponse,
  TailoredApplicationResponse,
  TailorUpdateRequest,
} from "../types";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

async function parseError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as { detail?: string };
    return parsed.detail || text || `Request failed with status ${response.status}`;
  } catch {
    return text || `Request failed with status ${response.status}`;
  }
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json() as Promise<T>;
}

export function getHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/health");
}

export function getDashboard(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/dashboard");
}

export async function getProfile(): Promise<MasterProfileResponse | null> {
  const response = await fetch(`${API_BASE_URL}/profile`, {
    headers: { "Content-Type": "application/json" },
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json() as Promise<MasterProfileResponse>;
}

export function saveProfile(
  payload: MasterProfile
): Promise<MasterProfileResponse> {
  return apiFetch<MasterProfileResponse>("/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function listProfiles(): Promise<MasterProfileResponse[]> {
  return apiFetch<MasterProfileResponse[]>("/profile/list");
}

export function createProfile(
  payload: MasterProfile
): Promise<MasterProfileResponse> {
  return apiFetch<MasterProfileResponse>("/profile", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateProfileById(
  profileId: string,
  payload: MasterProfile
): Promise<MasterProfileResponse> {
  return apiFetch<MasterProfileResponse>(`/profile/${profileId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function setDefaultProfile(
  profileId: string
): Promise<MasterProfileResponse> {
  return apiFetch<MasterProfileResponse>(`/profile/${profileId}/default`, {
    method: "POST",
  });
}

export async function deleteProfile(profileId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/profile/${profileId}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

export function handleMissingSkillAction(
  profileId: string,
  payload: {
    skill_name: string;
    action: "add_to_profile" | "mark_as_learning";
    application_id?: string | null;
  }
): Promise<MissingSkillActionResponse> {
  return apiFetch<MissingSkillActionResponse>(
    `/profile/${profileId}/missing-skill`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function uploadCV(file: File): Promise<CVDocumentMetadata> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/cv/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json() as Promise<CVDocumentMetadata>;
}

export async function getLatestCV(): Promise<CVDocumentMetadata | null> {
  const response = await fetch(`${API_BASE_URL}/cv/latest`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json() as Promise<CVDocumentMetadata>;
}

export async function extractCVProfile(
  documentId: string
): Promise<CVExtractionResponse> {
  const response = await fetch(`${API_BASE_URL}/cv/${documentId}/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json() as Promise<CVExtractionResponse>;
}

export function confirmCVProfile(
  documentId: string,
  profile: MasterProfile,
  options?: { profileId?: string | null; createAsNew?: boolean }
): Promise<MasterProfileResponse> {
  return apiFetch<MasterProfileResponse>("/cv/confirm", {
    method: "POST",
    body: JSON.stringify({
      document_id: documentId,
      profile,
      profile_id: options?.profileId ?? null,
      create_as_new: options?.createAsNew ?? false,
    }),
  });
}

export function analyzeJob(payload: JobAnalyzeRequest): Promise<JobResponse> {
  return apiFetch<JobResponse>("/jobs/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listJobs(): Promise<JobResponse[]> {
  return apiFetch<JobResponse[]>("/jobs");
}

export function createTailoredApplication(
  jobId: string,
  profileId?: string | null
): Promise<TailoredApplicationResponse> {
  return apiFetch<TailoredApplicationResponse>("/tailor", {
    method: "POST",
    body: JSON.stringify({ job_id: jobId, profile_id: profileId ?? null }),
  });
}

export function listTailoredApplications(): Promise<
  TailoredApplicationResponse[]
> {
  return apiFetch<TailoredApplicationResponse[]>("/tailor");
}

export function getTailoredApplication(
  id: string
): Promise<TailoredApplicationResponse> {
  return apiFetch<TailoredApplicationResponse>(`/tailor/${id}`);
}

export function updateTailoredApplication(
  id: string,
  payload: TailorUpdateRequest
): Promise<TailoredApplicationResponse> {
  return apiFetch<TailoredApplicationResponse>(`/tailor/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

async function downloadPdfEndpoint(
  path: string,
  filename: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadTailoredPdf(
  id: string,
  filename = "tailored_cv.pdf"
): Promise<void> {
  return downloadPdfEndpoint(`/tailor/${id}/pdf`, filename);
}

export function downloadCoverLetterPdf(
  id: string,
  filename = "cover_letter.pdf"
): Promise<void> {
  return downloadPdfEndpoint(`/tailor/${id}/cover-letter/pdf`, filename);
}
