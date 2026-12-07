import csv
import io
import os
import re
from decimal import Decimal, InvalidOperation
from typing import List
from .schemas import AssignmentMetadataRequest, CertificatePrepareRequest, CsvValidateRequest

REQUIRED_CSV_COLUMNS = [
    "prompt",
    "option_a",
    "option_b",
    "option_c",
    "option_d",
    "correct_options",
    "marks",
]

ALLOWED_ASSIGNMENT_MIME_TYPES = {
    "application/pdf": [".pdf"],
    "text/plain": [".txt", ".py", ".sql", ".md"],
    "text/markdown": [".md"],
    "application/zip": [".zip"],
    "application/x-zip-compressed": [".zip"],
    "image/png": [".png"],
    "image/jpeg": [".jpg", ".jpeg"],
}

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_cell(value: str) -> str:
    trimmed = value.strip()
    if trimmed.startswith(FORMULA_PREFIXES):
        return "'" + trimmed
    return trimmed


def validate_question_csv(payload: CsvValidateRequest) -> dict:
    if len(payload.csv_content.encode("utf-8")) > 2 * 1024 * 1024:
        return {
            "valid": False,
            "errors": [{"row": 0, "message": "CSV file exceeds the 2 MB maximum limit."}],
            "preview": [],
        }

    reader = csv.DictReader(io.StringIO(payload.csv_content))
    if not reader.fieldnames:
        return {
            "valid": False,
            "errors": [{"row": 0, "message": "CSV file is empty or missing header columns."}],
            "preview": [],
        }

    normalized_headers = [h.strip().lower() for h in reader.fieldnames]
    missing = [col for col in REQUIRED_CSV_COLUMNS if col not in normalized_headers]
    if missing:
        return {
            "valid": False,
            "errors": [
                {
                    "row": 1,
                    "message": f"Missing required CSV columns: {', '.join(missing)}.",
                }
            ],
            "preview": [],
        }

    errors: List[dict] = []
    preview: List[dict] = []
    seen_prompts = set()

    for idx, raw_row in enumerate(reader, start=2):
        if idx - 1 > payload.max_rows:
            errors.append(
                {
                    "row": idx,
                    "message": f"CSV exceeds maximum allowed {payload.max_rows} question rows.",
                }
            )
            break

        row = {k.strip().lower(): (v or "").strip() for k, v in raw_row.items() if k}
        prompt = sanitize_cell(row.get("prompt", ""))
        if len(prompt) < 5:
            errors.append({"row": idx, "message": "Question prompt must be at least 5 characters."})
            continue

        prompt_key = prompt.lower()
        if prompt_key in seen_prompts:
            errors.append({"row": idx, "message": "Duplicate question prompt detected in CSV."})
            continue
        seen_prompts.add(prompt_key)

        options = [
            sanitize_cell(row.get("option_a", "")),
            sanitize_cell(row.get("option_b", "")),
            sanitize_cell(row.get("option_c", "")),
            sanitize_cell(row.get("option_d", "")),
        ]
        non_empty_options = [o for o in options if o]
        if len(non_empty_options) < 2:
            errors.append({"row": idx, "message": "At least 2 non-empty options (A-D) are required."})
            continue

        correct_raw = row.get("correct_options", "").upper()
        correct_letters = [c.strip() for c in correct_raw.split(",") if c.strip()]
        valid_letters = {"A", "B", "C", "D"}
        if not correct_letters or any(c not in valid_letters for c in correct_letters):
            errors.append(
                {
                    "row": idx,
                    "message": "correct_options must contain valid option letters (e.g., A or A,C).",
                }
            )
            continue

        letter_index = {"A": 0, "B": 1, "C": 2, "D": 3}
        if any(not options[letter_index[c]] for c in correct_letters):
            errors.append(
                {
                    "row": idx,
                    "message": "correct_options references an empty option.",
                }
            )
            continue

        try:
            marks = Decimal(row.get("marks", "1"))
            if marks <= 0:
                raise InvalidOperation()
        except InvalidOperation:
            errors.append({"row": idx, "message": "marks must be a positive number."})
            continue

        preview.append(
            {
                "prompt": prompt,
                "options": [
                    {"label": opt, "isCorrect": chr(65 + i) in correct_letters}
                    for i, opt in enumerate(options)
                    if opt
                ],
                "allowMultiple": len(correct_letters) > 1,
                "marks": str(marks),
                "explanation": sanitize_cell(row.get("explanation", "")),
            }
        )

    return {
        "valid": len(errors) == 0 and len(preview) > 0,
        "total_rows": len(preview) + len(errors),
        "valid_rows": len(preview),
        "errors": errors,
        "preview": preview,
    }


def validate_assignment_metadata(payload: AssignmentMetadataRequest) -> dict:
    clean_name = os.path.basename(payload.filename.strip())
    clean_name = re.sub(r"[^a-zA-Z0-9._-]", "_", clean_name)
    _, ext = os.path.splitext(clean_name.lower())

    if payload.size_bytes <= 0:
        return {"valid": False, "code": "VALIDATION_FAILED", "message": "Uploaded file cannot be empty."}

    if payload.size_bytes > payload.max_size_bytes:
        max_mb = round(payload.max_size_bytes / (1024 * 1024))
        size_mb = f"{payload.size_bytes / (1024 * 1024):.1f}"
        return {
            "valid": False,
            "code": "FILE_SIZE_EXCEEDED",
            "message": f"Your selected file is {size_mb} MB. The maximum allowed size is {max_mb} MB.",
        }

    allowed_exts = ALLOWED_ASSIGNMENT_MIME_TYPES.get(payload.declared_mime_type.lower())
    if not allowed_exts or ext not in allowed_exts:
        return {
            "valid": False,
            "code": "UNSUPPORTED_FILE_TYPE",
            "message": "This file format is not supported. Accepted formats: PDF, TXT, PY, SQL, MD, ZIP, PNG, JPG.",
        }

    return {
        "valid": True,
        "safe_filename": clean_name,
        "extension": ext,
        "mime_type": payload.declared_mime_type.lower(),
        "size_bytes": payload.size_bytes,
    }


def prepare_certificate_payload(payload: CertificatePrepareRequest) -> dict:
    return {
        "certificate_number": payload.certificate_number.strip(),
        "learner_name": payload.learner_name.strip(),
        "course_title": payload.course_title.strip(),
        "issued_at_iso": payload.issued_at_iso,
        "verification_url": payload.verification_url.strip(),
        "instructor_name": (payload.instructor_name or "EduSphere Faculty").strip(),
        "issuer": "EduSphere Learning Platform",
    }
