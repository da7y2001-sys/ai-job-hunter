from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path
import re

import pymupdf
from jinja2 import Environment, FileSystemLoader, select_autoescape
from playwright.sync_api import sync_playwright
from starlette.concurrency import run_in_threadpool

from app.schemas.application import TailoredCV
from app.schemas.profile import SkillItem

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)

# Controlled layout presets: (font_size_pt, margin_v_mm, margin_h_mm, line_height)
# Stops at the first preset that fits within 1 A4 page; never shrinks below 8.7pt.
CV_LAYOUT_PRESETS: list[tuple[float, int, int, float]] = [
    (9.8, 11, 14, 1.32),
    (9.2, 9, 12, 1.26),
    (8.7, 8, 11, 1.22),
]

SKILL_CATEGORY_RULES: list[tuple[str, tuple[str, ...]]] = [
    (
        "Programming Languages",
        (
            "python", "javascript", "typescript", "java", "c++", "c#", "go",
            "rust", "sql", "html", "css", "bash", "php", "kotlin", "swift", "dart",
        ),
    ),
    (
        "Frontend",
        (
            "react", "next.js", "nextjs", "vue", "angular", "vite", "tailwind",
            "tailwindcss", "bootstrap", "redux", "html5", "css3", "sass", "framer",
        ),
    ),
    (
        "Backend & APIs",
        (
            "fastapi", "django", "flask", "node", "node.js", "express", "nestjs",
            "spring", "rest", "restful", "graphql", "uvicorn", "pydantic", "jwt", "oauth",
        ),
    ),
    (
        "Databases",
        (
            "mongodb", "postgresql", "postgres", "mysql", "sqlite", "redis",
            "firebase", "supabase", "prisma", "mongoose", "sql server",
        ),
    ),
    (
        "Tools & DevOps",
        (
            "git", "github", "docker", "kubernetes", "linux", "aws", "gcp",
            "azure", "ci/cd", "nginx", "postman", "jira", "playwright", "pytest",
        ),
    ),
    (
        "Data Analysis",
        (
            "pandas", "numpy", "matplotlib", "seaborn", "power bi", "tableau",
            "excel", "scikit-learn", "scipy", "jupyter",
        ),
    ),
    (
        "AI & Computer Vision",
        (
            "opencv", "yolo", "tensorflow", "pytorch", "keras", "gemini",
            "llm", "nlp", "computer vision", "machine learning", "deep learning",
            "mediapipe", "hugging face",
        ),
    ),
]


def infer_skill_category(skill: SkillItem) -> str:
    """Use explicit category if meaningful, otherwise infer from skill name."""
    explicit = (skill.category or "").strip()
    if explicit and explicit.lower() != "other":
        return explicit

    lowered = skill.name.strip().lower()
    for category, keywords in SKILL_CATEGORY_RULES:
        for kw in keywords:
            if kw == lowered:
                return category
            if len(kw) >= 3 and re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", lowered):
                return category
    return "Other"


def group_skills_by_category(skills: list[SkillItem]) -> list[dict]:
    """Group skills by category in a clean, consistent ATS order."""
    ordered_categories = [cat for cat, _ in SKILL_CATEGORY_RULES] + ["Other"]
    grouped: OrderedDict[str, list[str]] = OrderedDict()

    for skill in skills:
        cat = infer_skill_category(skill)
        grouped.setdefault(cat, []).append(skill.name)

    result: list[dict] = []
    for cat in ordered_categories:
        if cat != "Other" and cat in grouped:
            result.append({"category": cat, "skill_names": grouped.pop(cat)})
    other_items = grouped.pop("Other", None)
    for cat, items in grouped.items():
        result.append({"category": cat, "skill_names": items})
    if other_items:
        result.append({"category": "Other", "skill_names": other_items})
    return result


def normalize_url(url: str) -> str:
    """Ensure external URLs have an https:// scheme so PDF links are clickable."""
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith(("http://", "https://", "mailto:")):
        return cleaned
    return f"https://{cleaned}"


def _build_contact_items(cv: TailoredCV) -> list[dict]:
    items: list[dict] = []
    if cv.email:
        items.append({"label": cv.email, "href": f"mailto:{cv.email.strip()}"})
    if cv.phone:
        items.append({"label": cv.phone, "href": ""})
    if cv.location:
        items.append({"label": cv.location, "href": ""})
    if cv.links.github:
        items.append({"label": "GitHub", "href": normalize_url(cv.links.github)})
    if cv.links.linkedin:
        items.append({"label": "LinkedIn", "href": normalize_url(cv.links.linkedin)})
    if cv.links.portfolio:
        items.append({"label": "Portfolio", "href": normalize_url(cv.links.portfolio)})
    return items


def _dedupe_location(company: str, location: str) -> str:
    loc = (location or "").strip()
    if not loc:
        return ""
    if loc.lower() in (company or "").lower():
        return ""
    return loc


def _dedupe_field(degree: str, field: str) -> str:
    fld = (field or "").strip()
    if not fld:
        return ""
    if fld.lower() in (degree or "").lower():
        return ""
    return fld


def render_cv_html(
    cv: TailoredCV,
    *,
    font_size_pt: float = 9.8,
    margin_v_mm: int = 11,
    margin_h_mm: int = 14,
    line_height: float = 1.32,
) -> str:
    """Render the Classic ATS HTML template from a TailoredCV."""
    template = _jinja_env.get_template("cv_ats.html")
    return template.render(
        cv=cv,
        contact_items=_build_contact_items(cv),
        grouped_skills=group_skills_by_category(cv.skills),
        normalize_url=normalize_url,
        dedupe_location=_dedupe_location,
        dedupe_field=_dedupe_field,
        font_size_pt=font_size_pt,
        margin_v_mm=margin_v_mm,
        margin_h_mm=margin_h_mm,
        line_height=line_height,
    )


def render_cover_letter_html(
    cv: TailoredCV,
    job_title: str,
    company: str,
    cover_letter: str,
) -> str:
    """Render the Cover Letter HTML template matching the CV's visual identity."""
    template = _jinja_env.get_template("cover_letter.html")
    return template.render(
        cv=cv,
        contact_items=_build_contact_items(cv),
        job_title=job_title,
        company=company,
        cover_letter=cover_letter,
        formatted_date=datetime.now(timezone.utc).strftime("%B %d, %Y"),
    )


def get_pdf_page_count(pdf_bytes: bytes) -> int:
    """Return the number of pages in a generated PDF byte stream."""
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        return doc.page_count
    finally:
        doc.close()


def _render_single_html_to_pdf(page, html_content: str) -> bytes:
    page.set_content(html_content, wait_until="load")
    return page.pdf(
        format="A4",
        print_background=True,
        prefer_css_page_size=True,
    )


def _cv_to_autofit_pdf_bytes_sync(cv: TailoredCV) -> bytes:
    """
    Render CV to A4 PDF, trying controlled readable presets to fit 1 page.
    If content still exceeds 1 page at the minimum readable preset, allow 2+ pages.
    """
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            last_pdf = b""
            for font_size_pt, margin_v_mm, margin_h_mm, line_height in CV_LAYOUT_PRESETS:
                html_content = render_cv_html(
                    cv,
                    font_size_pt=font_size_pt,
                    margin_v_mm=margin_v_mm,
                    margin_h_mm=margin_h_mm,
                    line_height=line_height,
                )
                pdf_bytes = _render_single_html_to_pdf(page, html_content)
                last_pdf = pdf_bytes
                if get_pdf_page_count(pdf_bytes) <= 1:
                    return pdf_bytes
            return last_pdf
        finally:
            browser.close()


def _html_to_pdf_bytes_sync(html_content: str) -> bytes:
    """Render arbitrary HTML to A4 PDF bytes using Playwright headless Chromium."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            return _render_single_html_to_pdf(page, html_content)
        finally:
            browser.close()


async def generate_cv_pdf(cv: TailoredCV) -> bytes:
    """Asynchronously generate an ATS-friendly A4 PDF from a TailoredCV."""
    return await run_in_threadpool(_cv_to_autofit_pdf_bytes_sync, cv)


async def generate_cover_letter_pdf(
    cv: TailoredCV,
    job_title: str,
    company: str,
    cover_letter: str,
) -> bytes:
    """Asynchronously generate an A4 PDF for the tailored cover letter."""
    html_content = render_cover_letter_html(cv, job_title, company, cover_letter)
    return await run_in_threadpool(_html_to_pdf_bytes_sync, html_content)
