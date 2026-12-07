import csv
import io
import json
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.config import settings


@dataclass
class DocumentOCRResult:
    text: str
    language: str
    provider_name: str
    pages: list[dict[str, Any]] = field(default_factory=list)
    tables: list[dict[str, Any]] = field(default_factory=list)
    paragraphs: list[dict[str, Any]] = field(default_factory=list)
    key_value_pairs: list[dict[str, Any]] = field(default_factory=list)


class DocumentIntelligenceProvider(Protocol):
    def extract(self, content: bytes, mime_type: str, filename: str) -> DocumentOCRResult: ...


def detect_language(text: str) -> str:
    """Lightweight language heuristic targeting EN, DE, and BG."""
    if re.search(r"[\u0400-\u04FF]", text):
        return "bg"
    lowered = text.lower()
    de_markers = ("rechnung", "gesamtbetrag", "datum", "vertrag", "sehr geehrte", "mwst", "fällig")
    if any(m in lowered for m in de_markers) or re.search(r"[äöüß]", lowered):
        return "de"
    return "en"


def _extract_kv_from_text(text: str) -> list[dict[str, Any]]:
    pairs: list[dict[str, Any]] = []
    for idx, line in enumerate(text.splitlines(), start=1):
        if ":" in line:
            key, _, val = line.partition(":")
            k, v = key.strip(), val.strip()
            if 1 <= len(k) <= 60 and v:
                pairs.append({"key": k, "value": v, "page": 1, "line": idx})
    return pairs


class LocalDocumentParser:
    """Cost-effective local extractor for machine-readable formats (TXT, CSV, JSON, DOCX, digital PDF, image metadata)."""

    def extract(self, content: bytes, mime_type: str, filename: str) -> DocumentOCRResult:
        pages: list[dict[str, Any]] = []
        tables: list[dict[str, Any]] = []
        text = ""

        if mime_type == "application/pdf" or filename.lower().endswith(".pdf"):
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content))
            chunks: list[str] = []
            for idx, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""
                chunks.append(page_text)
                pages.append({"page_number": idx, "char_count": len(page_text)})
            text = "\n\n".join(chunks).strip()
        elif (
            mime_type
            == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            or filename.lower().endswith(".docx")
        ):
            from docx import Document as DocxDocument

            doc = DocxDocument(io.BytesIO(content))
            para_texts = [p.text for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                rows = [[cell.text.strip() for cell in row.cells] for row in table.rows]
                tables.append({"rows": rows})
            text = "\n".join(para_texts)
            pages.append({"page_number": 1, "char_count": len(text)})
        elif mime_type == "text/csv" or filename.lower().endswith(".csv"):
            decoded = content.decode("utf-8", errors="replace")
            rows = list(csv.reader(io.StringIO(decoded)))
            tables.append({"rows": rows})
            text = decoded
            pages.append({"page_number": 1, "char_count": len(text)})
        elif mime_type == "application/json" or filename.lower().endswith(".json"):
            decoded = content.decode("utf-8", errors="replace")
            try:
                parsed = json.loads(decoded)
                text = json.dumps(parsed, indent=2, ensure_ascii=False)
            except Exception:
                text = decoded
            pages.append({"page_number": 1, "char_count": len(text)})
        elif mime_type in {"image/png", "image/jpeg"}:
            from PIL import Image

            with Image.open(io.BytesIO(content)) as img:
                width, height = img.size
                fmt = img.format or mime_type
            text = f"[Image document: {filename} ({fmt}, {width}x{height}px). Configure Azure AI Document Intelligence for OCR.]"
            pages.append({"page_number": 1, "width": width, "height": height})
        else:
            text = content.decode("utf-8", errors="replace")
            pages.append({"page_number": 1, "char_count": len(text)})

        paragraphs = [
            {"page": 1, "index": i, "content": p.strip()}
            for i, p in enumerate(text.split("\n\n"))
            if p.strip()
        ]
        kv_pairs = _extract_kv_from_text(text)
        return DocumentOCRResult(
            text=text,
            language=detect_language(text),
            provider_name="local_parser",
            pages=pages,
            tables=tables,
            paragraphs=paragraphs,
            key_value_pairs=kv_pairs,
        )


class AzureDocumentIntelligenceProvider:
    def __init__(self, endpoint: str) -> None:
        self._endpoint = endpoint

    def extract(self, content: bytes, mime_type: str, filename: str) -> DocumentOCRResult:
        from azure.ai.documentintelligence import DocumentIntelligenceClient
        from azure.identity import DefaultAzureCredential

        credential = DefaultAzureCredential()
        with DocumentIntelligenceClient(
            endpoint=self._endpoint, credential=credential
        ) as client:
            poller = client.begin_analyze_document(
                "prebuilt-layout",
                body=io.BytesIO(content),
                content_type=mime_type,
            )
            result = poller.result()

        text = result.content or ""
        pages = [
            {
                "page_number": p.page_number,
                "width": p.width,
                "height": p.height,
                "unit": p.unit,
            }
            for p in (result.pages or [])
        ]
        paragraphs = [
            {
                "content": p.content,
                "bounding_regions": [
                    {"page": br.page_number, "polygon": br.polygon}
                    for br in (p.bounding_regions or [])
                ],
            }
            for p in (result.paragraphs or [])
        ]
        tables = [
            {
                "row_count": t.row_count,
                "column_count": t.column_count,
                "cells": [
                    {
                        "row": c.row_index,
                        "col": c.column_index,
                        "content": c.content,
                    }
                    for c in (t.cells or [])
                ],
            }
            for t in (result.tables or [])
        ]
        return DocumentOCRResult(
            text=text,
            language=detect_language(text),
            provider_name="azure_document_intelligence",
            pages=pages,
            tables=tables,
            paragraphs=paragraphs,
            key_value_pairs=_extract_kv_from_text(text),
        )


def extract_document_content(
    content: bytes, mime_type: str, filename: str
) -> DocumentOCRResult:
    """Use local parser for machine-readable docs to save cost; use Azure Doc Intelligence for scanned PDFs/images when configured."""
    local_parser = LocalDocumentParser()
    is_image = mime_type in {"image/png", "image/jpeg"}
    is_pdf = mime_type == "application/pdf" or filename.lower().endswith(".pdf")

    use_azure = (
        settings.DISPATCH_PROVIDER_MODE == "azure"
        and bool(settings.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT)
    )

    if use_azure and is_image:
        return AzureDocumentIntelligenceProvider(
            settings.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT  # type: ignore[arg-type]
        ).extract(content, mime_type, filename)

    local_result = local_parser.extract(content, mime_type, filename)
    if use_azure and is_pdf and len(local_result.text.strip()) < 40:
        return AzureDocumentIntelligenceProvider(
            settings.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT  # type: ignore[arg-type]
        ).extract(content, mime_type, filename)

    return local_result
