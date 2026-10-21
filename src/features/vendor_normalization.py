"""
vendor_normalization.py
-----------------------
Forensic vendor name normalization and entity resolution engine.

Features:
- Unicode normalization, punctuation cleaning, and case flattening.
- Indian and international corporate legal entity suffix canonicalization (Pvt Ltd, LLP, JV, etc.).
- Fuzzy string similarity calculation with configurable thresholds.
- Safety constraint: NEVER auto-merge low-confidence matches (< 0.90).
"""

import difflib
import re
from typing import Dict, List, Optional, Set, Tuple

# Canonical corporate suffix mappings
SUFFIX_MAPPINGS: List[Tuple[re.Pattern, str]] = [
    # Limited Liability Partnership (must match before single LIMITED)
    (re.compile(r"\b(LIMITED\s+LIABILITY\s+PARTNERSHIP|L\s*L\s*P|LLP)\b", re.IGNORECASE), "LLP"),
    # Private Limited variations (must match before single LIMITED)
    (
        re.compile(r"\b(P\s*V\s*T\s+L\s*T\s*D|PVT\s*LTD|PRIVATE\s+LIMITED|P\s+LTD|PVT\s+LIMITED)\b", re.IGNORECASE),
        "PVT LTD",
    ),
    # Public Limited variations
    (re.compile(r"\b(PUBLIC\s+LIMITED|LIMITED|LTD)\b", re.IGNORECASE), "LTD"),
    # Joint Venture
    (re.compile(r"\b(JOINT\s+VENTURE|J\.?V\.?)\b", re.IGNORECASE), "JV"),
    # Corporation / Incorporated
    (re.compile(r"\b(CORPORATION|CORP\.?)\b", re.IGNORECASE), "CORP"),
    (re.compile(r"\b(INCORPORATED|INC\.?)\b", re.IGNORECASE), "INC"),
    # Company
    (re.compile(r"\b(COMPANY|CO\.?)\b", re.IGNORECASE), "CO"),
    # Enterprises / Associates
    (re.compile(r"\b(ENTERPRISES|ENTERPRISE)\b", re.IGNORECASE), "ENTERPRISES"),
    (re.compile(r"\b(ASSOCIATES|ASSOC\.?|ASSOCIATE)\b", re.IGNORECASE), "ASSOCIATES"),
    # Proprietorship / Agency
    (re.compile(r"\b(PROPRIETORSHIP|PROP\.?)\b", re.IGNORECASE), "PROP"),
]

# Noise punctuation to strip
PUNCTUATION_PATTERN = re.compile(r"[^\w\s]")
WHITESPACE_PATTERN = re.compile(r"\s+")

AUTO_MERGE_THRESHOLD = 0.90
REVIEWABLE_THRESHOLD = 0.75


def clean_base_name(name: str) -> str:
    """Perform baseline string cleaning: uppercase, unescape, and trim whitespace."""
    if not name or not isinstance(name, str):
        return ""
    text = name.strip().upper()
    # Replace ampersands with AND
    text = re.sub(r"&", " AND ", text)
    # Remove special punctuation like brackets, dots, commas, quotes
    text = PUNCTUATION_PATTERN.sub(" ", text)
    # Collapse multiple whitespaces
    text = WHITESPACE_PATTERN.sub(" ", text).strip()
    return text


def normalize_vendor_name(raw_name: str) -> str:
    """Normalize a vendor name into a canonical representation.

    Examples:
        'WAPCOS Limited.' -> 'WAPCOS LTD'
        'URS Scott Wilson India Pvt. Ltd.' -> 'URS SCOTT WILSON INDIA PVT LTD'
        'Venera Softwares Private Limited' -> 'VENERA SOFTWARES PVT LTD'
        'THE WESTERN PRECISION INSTRUMENTS EMPORIUM' -> 'WESTERN PRECISION INSTRUMENTS EMPORIUM'
    """
    cleaned = clean_base_name(raw_name)
    if not cleaned:
        return ""

    # Remove leading definite article "THE " if present
    if cleaned.startswith("THE "):
        cleaned = cleaned[4:].strip()

    # Standardize corporate suffixes
    for pattern, replacement in SUFFIX_MAPPINGS:
        cleaned = pattern.sub(replacement, cleaned)

    # Re-collapse whitespace
    cleaned = WHITESPACE_PATTERN.sub(" ", cleaned).strip()
    return cleaned


def strip_corporate_suffixes(normalized_name: str) -> str:
    """Strip all corporate entity markers to compare the core distinct root name."""
    core = normalized_name
    suffixes = ["PVT LTD", "LTD", "LLP", "JV", "CORP", "INC", "CO", "ENTERPRISES", "ASSOCIATES", "PROP"]
    for s in suffixes:
        core = re.sub(rf"\b{s}\b", "", core).strip()
    return WHITESPACE_PATTERN.sub(" ", core).strip()


def calculate_similarity(name1: str, name2: str) -> float:
    """Calculate token-aware similarity score between two vendor names in range [0.0, 1.0]."""
    norm1 = normalize_vendor_name(name1)
    norm2 = normalize_vendor_name(name2)

    if not norm1 or not norm2:
        return 0.0

    if norm1 == norm2:
        return 1.0

    # Token-level exact match (ignoring order)
    tokens1 = set(norm1.split())
    tokens2 = set(norm2.split())
    if tokens1 == tokens2:
        return 0.98

    # Calculate token Jaccard similarity
    intersection = tokens1.intersection(tokens2)
    union = tokens1.union(tokens2)
    jaccard = len(intersection) / len(union) if union else 0.0

    # Calculate character-level SequenceMatcher ratio
    char_ratio = difflib.SequenceMatcher(None, norm1, norm2).ratio()

    # Core name similarity (without legal suffixes)
    core1 = strip_corporate_suffixes(norm1)
    core2 = strip_corporate_suffixes(norm2)
    core_ratio = difflib.SequenceMatcher(None, core1, core2).ratio() if core1 and core2 else 0.0

    # Composite weighted similarity score
    composite = (0.4 * char_ratio) + (0.3 * jaccard) + (0.3 * core_ratio)
    return round(composite, 4)


def fuzzy_match_vendors(
    raw_name: str,
    candidate_names: List[str],
    auto_merge_threshold: float = AUTO_MERGE_THRESHOLD,
    review_threshold: float = REVIEWABLE_THRESHOLD,
) -> Tuple[Optional[str], float, str]:
    """Find best match among candidates and categorize confidence level.

    Returns:
        (best_match, match_confidence, match_status)
        where match_status in ('auto_merge', 'review_required', 'distinct_entity')
    """
    if not candidate_names:
        return None, 0.0, "distinct_entity"

    norm_target = normalize_vendor_name(raw_name)
    best_candidate: Optional[str] = None
    best_score: float = 0.0

    for cand in candidate_names:
        score = calculate_similarity(norm_target, cand)
        if score > best_score:
            best_score = score
            best_candidate = cand

    if best_score >= auto_merge_threshold:
        return best_candidate, best_score, "auto_merge"
    elif best_score >= review_threshold:
        return best_candidate, best_score, "review_required"
    else:
        return None, best_score, "distinct_entity"
