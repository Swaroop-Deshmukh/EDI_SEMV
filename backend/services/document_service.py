"""Document upload parsing, Tesseract OCR, field extraction, and invoice risk checks."""

import csv
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import zlib
from pathlib import Path
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from backend.core.logging import get_logger
from backend.db.models import Tender

logger = get_logger("document_service")

DEFAULT_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]

GSTIN_RE = re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
INVOICE_NO_RE = re.compile(
    r"(?:invoice\s*(?:no\.?|number|#)|bill\s*(?:no\.?|number)|voucher\s*(?:no\.?|number))\s*[:\-]?\s*([A-Z0-9/\-]{3,32})",
    re.IGNORECASE,
)
DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{2,4})\b")
AMOUNT_RE = re.compile(
    r"(?:grand\s*total|total\s*amount|invoice\s*total|net\s*payable|total)\s*[:\-]?\s*(?:INR|Rs\.?|₹|USD|\$)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
    re.IGNORECASE,
)
VENDOR_RE = re.compile(
    r"(?:supplier|vendor|contractor|from|billed\s*by|m/s)\s*[:\-]?\s*([A-Za-z0-9 &.,()\-]{3,80})",
    re.IGNORECASE,
)


def _find_tesseract() -> Optional[str]:
    found = shutil.which("tesseract")
    if found:
        return found
    for path in DEFAULT_TESSERACT_PATHS:
        if os.path.isfile(path):
            return path
    return None


def _extract_pdf_text(raw_bytes: bytes) -> str:
    """Extract embedded text from digital PDFs using stdlib zlib without external PDF packages."""
    chunks: List[str] = []

    def _collect_text_operators(decoded: str) -> None:
        for m in re.finditer(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", decoded):
            txt = m.group(1).replace(r"\(", "(").replace(r"\)", ")").replace(r"\\", "\\")
            if txt.strip():
                chunks.append(txt.strip())
        for arr_m in re.finditer(r"\[(.*?)\]\s*TJ", decoded, re.DOTALL):
            parts = re.findall(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", arr_m.group(1))
            joined = "".join(p.replace(r"\(", "(").replace(r"\)", ")") for p in parts).strip()
            if joined:
                chunks.append(joined)

    # Try compressed streams
    for stream_m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw_bytes, re.DOTALL):
        stream_data = stream_m.group(1)
        try:
            decompressed = zlib.decompress(stream_data).decode("latin-1", errors="ignore")
            _collect_text_operators(decompressed)
        except Exception:
            try:
                _collect_text_operators(stream_data.decode("latin-1", errors="ignore"))
            except Exception:
                continue

    if not chunks:
        _collect_text_operators(raw_bytes.decode("latin-1", errors="ignore"))

    return "\n".join(chunks).strip()


def _ocr_scanned_pdf(raw_bytes: bytes) -> tuple[str, Optional[str]]:
    """OCR a scanned PDF via embedded JPEG extraction, pdftoppm, or Windows WinRT PdfDocument."""
    tesseract_exe = _find_tesseract()
    if not tesseract_exe:
        return "", "Tesseract OCR binary is not installed on this host."

    # 1. Fast cross-platform path: extract embedded JPEG streams directly
    jpeg_chunks: List[str] = []
    start = 0
    while len(jpeg_chunks) < 3:
        soi = raw_bytes.find(b"\xff\xd8\xff", start)
        if soi == -1:
            break
        eoi = raw_bytes.find(b"\xff\xd9", soi + 3)
        if eoi == -1:
            break
        jpg_bytes = raw_bytes[soi : eoi + 2]
        start = eoi + 2
        if len(jpg_bytes) > 512:
            txt, _ = _run_tesseract_on_bytes(jpg_bytes, ".jpg")
            if txt:
                jpeg_chunks.append(txt)
    if jpeg_chunks:
        return "\n\n".join(jpeg_chunks).strip(), None

    # 2. Rasterize up to 3 pages using pdftoppm (Linux/Docker) or Windows WinRT PdfDocument
    with tempfile.TemporaryDirectory() as tmpdir:
        pdf_path = Path(tmpdir) / "input.pdf"
        pdf_path.write_bytes(raw_bytes)
        page_texts: List[str] = []

        pdftoppm = shutil.which("pdftoppm")
        if pdftoppm:
            out_prefix = str(Path(tmpdir) / "page")
            subprocess.run([pdftoppm, "-png", "-r", "200", "-l", "3", str(pdf_path), out_prefix], capture_output=True, timeout=30)
            for img in sorted(Path(tmpdir).glob("page-*.png")):
                txt, _ = _run_tesseract_on_bytes(img.read_bytes(), ".png")
                if txt:
                    page_texts.append(txt)
        elif os.name == "nt":
            ps_script = Path(tmpdir) / "render.ps1"
            ps_script.write_text(
                f"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' }})[0]
function Await($op, $type) {{ $m = $asTaskGeneric.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(); return $t.Result }}
function AwaitAction($op) {{ $t = $asTaskAction.Invoke($null, @($op)); $t.Wait() }}
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{str(pdf_path).replace("'", "''")}')) ([Windows.Storage.StorageFile])
$pdf = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$maxPages = [Math]::Min(3, [int]$pdf.PageCount)
for ($i = 0; $i -lt $maxPages; $i++) {{
    $page = $pdf.GetPage([uint32]$i)
    $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opts.DestinationWidth = [uint32]([Math]::Max(1600, $page.Size.Width * 2))
    AwaitAction ($page.RenderToStreamAsync($stream, $opts))
    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
    $len = [uint32]$stream.Size
    $null = Await ($reader.LoadAsync($len)) ([uint32])
    $bytes = New-Object byte[] $len
    $reader.ReadBytes($bytes)
    [System.IO.File]::WriteAllBytes((Join-Path '{tmpdir.replace("'", "''")}' ("page_" + $i + ".png")), $bytes)
    $reader.Dispose(); $stream.Dispose(); $page.Dispose()
}}
""".strip(),
                encoding="utf-8",
            )
            subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ps_script)], capture_output=True, timeout=45)
            for img in sorted(Path(tmpdir).glob("page_*.png")):
                txt, _ = _run_tesseract_on_bytes(img.read_bytes(), ".png")
                if txt:
                    page_texts.append(txt)

        if page_texts:
            return "\n\n".join(page_texts).strip(), None

    return "", "No text extracted from scanned PDF pages (ensure pages are legible or upload a PNG/JPG image)."


def _run_tesseract_on_bytes(raw_bytes: bytes, suffix: str) -> tuple[str, Optional[str]]:
    tesseract_exe = _find_tesseract()
    if not tesseract_exe:
        return "", "Tesseract OCR binary is not installed on this host."

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name

        proc = subprocess.run(
            [tesseract_exe, tmp_path, "stdout", "-l", "eng", "--psm", "6", "--oem", "3"],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if proc.returncode != 0:
            return "", f"Tesseract failed (exit {proc.returncode}): {(proc.stderr or '').strip()[:200]}"
        return (proc.stdout or "").strip(), None
    except Exception as exc:
        return "", f"Tesseract execution error: {exc}"
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def _extract_fields_from_text(text: str) -> Dict[str, Any]:
    gstin_m = GSTIN_RE.search(text.upper())
    pan_m = PAN_RE.search(text.upper())
    inv_m = INVOICE_NO_RE.search(text)
    date_m = DATE_RE.search(text)
    amt_m = AMOUNT_RE.search(text)
    vendor_m = VENDOR_RE.search(text)

    total_amount: Optional[float] = None
    if amt_m:
        try:
            total_amount = float(amt_m.group(1).replace(",", ""))
        except ValueError:
            total_amount = None

    currency = "INR" if ("INR" in text.upper() or "₹" in text or "RS" in text.upper()) else ("USD" if "USD" in text.upper() or "$" in text else None)

    return {
        "vendor_name": vendor_m.group(1).strip() if vendor_m else None,
        "invoice_number": inv_m.group(1).strip() if inv_m else None,
        "invoice_date": date_m.group(1).strip() if date_m else None,
        "gstin": gstin_m.group(0) if gstin_m else None,
        "pan": pan_m.group(0) if pan_m else None,
        "total_amount": total_amount,
        "currency": currency,
        "line_items": [],
    }


def _parse_csv_document(text: str) -> tuple[Dict[str, Any], str]:
    reader = csv.DictReader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return _extract_fields_from_text(text), text

    line_items: List[Dict[str, Any]] = []
    computed_total = 0.0
    has_amount = False
    vendor_name = None
    invoice_no = None
    invoice_date = None
    gstin = None

    for row in rows[:50]:
        lower = {str(k).strip().lower(): (str(v).strip() if v is not None else "") for k, v in row.items()}
        vendor_name = vendor_name or lower.get("vendor_name") or lower.get("vendor") or lower.get("supplier") or None
        invoice_no = invoice_no or lower.get("invoice_number") or lower.get("invoice_no") or None
        invoice_date = invoice_date or lower.get("invoice_date") or lower.get("date") or None
        gstin = gstin or lower.get("gstin") or None

        qty_raw = lower.get("quantity") or lower.get("qty")
        unit_raw = lower.get("unit_price") or lower.get("rate") or lower.get("price")
        amt_raw = lower.get("total_amount") or lower.get("amount") or lower.get("total")
        desc = lower.get("description") or lower.get("item") or lower.get("item_description") or "Line Item"

        qty = float(qty_raw.replace(",", "")) if qty_raw else None
        unit_p = float(unit_raw.replace(",", "")) if unit_raw else None
        amt = float(amt_raw.replace(",", "")) if amt_raw else None
        if amt is None and qty is not None and unit_p is not None:
            amt = round(qty * unit_p, 2)
        if amt is not None:
            computed_total += amt
            has_amount = True

        line_items.append(
            {
                "description": desc,
                "quantity": qty,
                "unit_price": unit_p,
                "total": amt,
            }
        )

    fields = {
        "vendor_name": vendor_name,
        "invoice_number": invoice_no,
        "invoice_date": invoice_date,
        "gstin": gstin,
        "pan": None,
        "total_amount": round(computed_total, 2) if has_amount else None,
        "currency": "INR",
        "line_items": line_items,
    }
    return fields, text[:4000]


def analyze_uploaded_document(
    db: Session,
    filename: str,
    raw_bytes: bytes,
    tender_id: Optional[UUID] = None,
) -> Dict[str, Any]:
    """Run OCR/text extraction, structured field parsing, and procurement document risk checks."""
    ext = Path(filename).suffix.lower()
    extracted_text = ""
    extraction_method = "unsupported"
    blocker: Optional[str] = None

    if ext in {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}:
        extraction_method = "tesseract_ocr"
        extracted_text, blocker = _run_tesseract_on_bytes(raw_bytes, ext)
        fields = _extract_fields_from_text(extracted_text) if extracted_text else {
            "vendor_name": None,
            "invoice_number": None,
            "invoice_date": None,
            "gstin": None,
            "pan": None,
            "total_amount": None,
            "currency": None,
            "line_items": [],
        }
    elif ext == ".pdf":
        extraction_method = "pdf_text_stream"
        extracted_text = _extract_pdf_text(raw_bytes)
        if not extracted_text:
            extraction_method = "pdf_tesseract_ocr"
            extracted_text, blocker = _ocr_scanned_pdf(raw_bytes)
        fields = _extract_fields_from_text(extracted_text) if extracted_text else {
            "vendor_name": None,
            "invoice_number": None,
            "invoice_date": None,
            "gstin": None,
            "pan": None,
            "total_amount": None,
            "currency": None,
            "line_items": [],
        }
    elif ext == ".csv":
        extraction_method = "csv_parser"
        text = raw_bytes.decode("utf-8", errors="replace")
        fields, extracted_text = _parse_csv_document(text)
    elif ext in {".txt", ".json"}:
        extraction_method = "text_parser"
        extracted_text = raw_bytes.decode("utf-8", errors="replace").strip()
        if ext == ".json":
            try:
                obj = json.loads(extracted_text)
                if isinstance(obj, dict):
                    fields = {
                        "vendor_name": obj.get("vendor_name") or obj.get("vendor"),
                        "invoice_number": obj.get("invoice_number"),
                        "invoice_date": obj.get("invoice_date"),
                        "gstin": obj.get("gstin"),
                        "pan": obj.get("pan"),
                        "total_amount": float(obj["total_amount"]) if obj.get("total_amount") is not None else None,
                        "currency": obj.get("currency") or "INR",
                        "line_items": obj.get("line_items") or [],
                    }
                else:
                    fields = _extract_fields_from_text(extracted_text)
            except Exception:
                fields = _extract_fields_from_text(extracted_text)
        else:
            fields = _extract_fields_from_text(extracted_text)
    else:
        blocker = f"Unsupported file format '{ext}'. Supported: PDF, PNG, JPG, CSV, TXT, JSON."
        fields = {
            "vendor_name": None,
            "invoice_number": None,
            "invoice_date": None,
            "gstin": None,
            "pan": None,
            "total_amount": None,
            "currency": None,
            "line_items": [],
        }

    tender: Optional[Tender] = None
    if tender_id:
        tender = db.query(Tender).filter(Tender.tender_id == tender_id).first()

    # Document Risk Checks (Flagged / No Flag / Insufficient Data)
    checks: List[Dict[str, Any]] = []
    doc_total = fields.get("total_amount")

    # 1. Inflated Invoice vs Tender Estimate
    if tender and tender.estimated_value is not None and float(tender.estimated_value) > 0 and doc_total is not None:
        est = float(tender.estimated_value)
        ratio = doc_total / est
        if ratio > 1.20:
            checks.append(
                {
                    "name": "Inflated Invoice Check",
                    "status": "Flagged",
                    "evidence": f"Extracted total ({doc_total:,.2f}) exceeds linked tender estimate (INR {est:,.2f}) by {(ratio - 1) * 100:.1f}%.",
                }
            )
        else:
            checks.append(
                {
                    "name": "Inflated Invoice Check",
                    "status": "No Flag",
                    "evidence": f"Extracted total ({doc_total:,.2f}) is within 20% of linked tender estimate (INR {est:,.2f}).",
                }
            )
    else:
        checks.append(
            {
                "name": "Inflated Invoice Check",
                "status": "Insufficient Data",
                "evidence": "Requires both a linked tender with estimated value and an extracted invoice total amount.",
            }
        )

    # 2. Statutory Tax Identifier Check (GSTIN / PAN)
    if not extracted_text:
        checks.append(
            {
                "name": "Tax & Vendor Identifier Verification",
                "status": "Insufficient Data",
                "evidence": blocker or "No text could be extracted to verify GSTIN or PAN.",
            }
        )
    elif fields.get("gstin") or fields.get("pan"):
        checks.append(
            {
                "name": "Tax & Vendor Identifier Verification",
                "status": "No Flag",
                "evidence": f"Valid identifier detected ({fields.get('gstin') or fields.get('pan')}).",
            }
        )
    else:
        checks.append(
            {
                "name": "Tax & Vendor Identifier Verification",
                "status": "Flagged",
                "evidence": "No 15-character GSTIN or 10-character PAN identifier found in extracted document text.",
            }
        )

    # 3. Threshold Proximity / Round-Figure Check
    if doc_total is None or doc_total <= 0:
        checks.append(
            {
                "name": "Threshold & Round-Number Check",
                "status": "Insufficient Data",
                "evidence": "Invoice total amount was not extracted.",
            }
        )
    else:
        near_thresh = any(0.85 * th <= doc_total < th for th in (2_500_000.0, 5_000_000.0, 10_000_000.0))
        is_round = doc_total >= 100_000 and doc_total % 100_000 == 0
        if near_thresh or is_round:
            reasons = []
            if near_thresh:
                reasons.append("within 85%-100% of statutory tender threshold (25L/50L/1Cr)")
            if is_round:
                reasons.append("exact multiple of INR 1,00,000")
            checks.append(
                {
                    "name": "Threshold & Round-Number Check",
                    "status": "Flagged",
                    "evidence": f"Amount {doc_total:,.2f} flagged: {'; '.join(reasons)}.",
                }
            )
        else:
            checks.append(
                {
                    "name": "Threshold & Round-Number Check",
                    "status": "No Flag",
                    "evidence": f"Amount {doc_total:,.2f} is neither suspiciously round nor clustered below statutory thresholds.",
                }
            )

    # 4. Line-Item Reconciliation Check
    line_items = fields.get("line_items") or []
    priced = [li for li in line_items if li.get("total") is not None]
    if not priced or doc_total is None:
        checks.append(
            {
                "name": "Line-Item Arithmetic Check",
                "status": "Insufficient Data",
                "evidence": "Structured line items with quantities/prices were not extracted from this document.",
            }
        )
    else:
        item_sum = sum(float(li["total"]) for li in priced)
        diff = abs(item_sum - float(doc_total))
        if doc_total > 0 and (diff / float(doc_total)) > 0.02:
            checks.append(
                {
                    "name": "Line-Item Arithmetic Check",
                    "status": "Flagged",
                    "evidence": f"Line-item sum ({item_sum:,.2f}) differs from total ({doc_total:,.2f}) by {diff:,.2f}.",
                }
            )
        else:
            checks.append(
                {
                    "name": "Line-Item Arithmetic Check",
                    "status": "No Flag",
                    "evidence": f"Sum of {len(priced)} line item(s) ({item_sum:,.2f}) reconciles with total.",
                }
            )

    return {
        "filename": filename,
        "extraction_method": extraction_method,
        "tesseract_available": _find_tesseract() is not None,
        "blocker": blocker,
        "extracted_text_preview": extracted_text[:4000],
        "extracted_fields": fields,
        "linked_tender": {
            "tender_id": str(tender.tender_id),
            "ocid": tender.ocid,
            "title": tender.title,
            "estimated_value": float(tender.estimated_value) if tender.estimated_value is not None else None,
        }
        if tender
        else None,
        "risk_checks": checks,
    }


def get_ocr_benchmark_samples(limit: int = 15) -> Dict[str, Any]:
    """Return real precomputed RVL-CDIP OCR evaluation samples from data/ocr/results/."""
    extracted_path = Path("data/ocr/results/preprocessed_invoice_extracted_fields.csv")
    eval_path = Path("data/ocr/results/ocr_preprocessed_evaluation.csv")

    samples: List[Dict[str, Any]] = []
    if extracted_path.exists():
        with open(extracted_path, "r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for idx, row in enumerate(reader):
                if idx >= limit:
                    break
                samples.append(
                    {
                        "record_id": row.get("record_id"),
                        "filename": row.get("filename"),
                        "vendor_name": row.get("vendor_name") or None,
                        "invoice_number": row.get("invoice_number") or None,
                        "invoice_date": row.get("invoice_date") or None,
                        "total_amount": row.get("total_amount") or None,
                        "currency": row.get("currency") or None,
                    }
                )

    eval_summary: Dict[str, Any] = {"evaluated_count": 0, "mean_similarity": None, "baseline_similarity": 0.253}
    if eval_path.exists():
        scores: List[float] = []
        with open(eval_path, "r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                try:
                    scores.append(float(row["similarity_score"]))
                except (KeyError, ValueError, TypeError):
                    continue
        if scores:
            eval_summary = {
                "evaluated_count": len(scores),
                "mean_similarity": round(sum(scores) / len(scores), 4),
                "min_similarity": round(min(scores), 4),
                "max_similarity": round(max(scores), 4),
                "baseline_similarity": 0.253,
            }

    return {
        "tesseract_available": _find_tesseract() is not None,
        "tesseract_path": _find_tesseract(),
        "eval_summary": eval_summary,
        "samples": samples,
    }
