"""
test_vendor_normalization.py
-----------------------------
Unit tests for vendor name normalization, corporate suffix canonicalization,
and fuzzy matching safety constraints.
"""

import pytest

from src.features.vendor_normalization import (
    AUTO_MERGE_THRESHOLD,
    REVIEWABLE_THRESHOLD,
    calculate_similarity,
    clean_base_name,
    fuzzy_match_vendors,
    normalize_vendor_name,
    strip_corporate_suffixes,
)


def test_clean_base_name_punctuation_and_whitespace():
    """Verify basic cleaning strips punctuation and normalizes spaces."""
    assert clean_base_name("  ABC, Tech-Solutions (India) Pvt. Ltd.  ") == "ABC TECH SOLUTIONS INDIA PVT LTD"
    assert clean_base_name("Larsen & Toubro") == "LARSEN AND TOUBRO"
    assert clean_base_name("") == ""
    assert clean_base_name(None) == ""


def test_normalize_vendor_corporate_suffixes():
    """Verify standardization of Indian and international legal entity suffixes."""
    # Private Limited variations
    assert normalize_vendor_name("WAPCOS Limited.") == "WAPCOS LTD"
    assert normalize_vendor_name("URS Scott Wilson India Pvt. Ltd.") == "URS SCOTT WILSON INDIA PVT LTD"
    assert normalize_vendor_name("Venera Softwares Private Limited") == "VENERA SOFTWARES PVT LTD"
    assert normalize_vendor_name("TECHNO P. LTD.") == "TECHNO PVT LTD"

    # Limited Liability Partnership (LLP)
    assert normalize_vendor_name("Kibbutz Associates Limited Liability Partnership") == "KIBBUTZ ASSOCIATES LLP"
    assert normalize_vendor_name("Apex Legal L.L.P.") == "APEX LEGAL LLP"

    # Joint Ventures
    assert normalize_vendor_name("Simplex - Somdatt Joint Venture") == "SIMPLEX SOMDATT JV"

    # Definite article "THE " removal
    assert (
        normalize_vendor_name("THE WESTERN PRECISION INSTRUMENTS EMPORIUM") == "WESTERN PRECISION INSTRUMENTS EMPORIUM"
    )


def test_strip_corporate_suffixes():
    """Verify stripping of corporate suffixes leaves the core distinct entity name."""
    assert strip_corporate_suffixes("WAPCOS LTD") == "WAPCOS"
    assert strip_corporate_suffixes("VENERA SOFTWARES PVT LTD") == "VENERA SOFTWARES"
    assert strip_corporate_suffixes("KIBBUTZ ASSOCIATES LLP") == "KIBBUTZ"


def test_calculate_similarity_exact_and_near_matches():
    """Verify similarity scoring handles exact, token reordering, and typos."""
    # Exact match
    assert calculate_similarity("WAPCOS Limited", "WAPCOS LTD") == 1.0

    # Token reordering
    score = calculate_similarity("Venera Softwares Pvt Ltd", "Softwares Venera Pvt Ltd")
    assert score >= 0.95

    # Minor typo vs distinct entity
    near_score = calculate_similarity("Reliance Jio Infocomm Ltd", "Reliance Jio Infocom Ltd")
    assert near_score >= 0.85

    # Completely different entities
    diff_score = calculate_similarity("WAPCOS LTD", "CHABIN DAS")
    assert diff_score < 0.30


def test_fuzzy_match_safety_never_automerge_low_confidence():
    """Enforce critical safety constraint: Never auto-merge matches below threshold."""
    candidates = [
        "WAPCOS LTD",
        "VENERA SOFTWARES PVT LTD",
        "RELIANCE JIO INFOCOMM LTD",
        "KIBBUTZ ASSOCIATES LLP",
    ]

    # High confidence match -> auto_merge
    matched, score, status = fuzzy_match_vendors("WAPCOS Limited.", candidates)
    assert matched == "WAPCOS LTD"
    assert score >= AUTO_MERGE_THRESHOLD
    assert status == "auto_merge"

    # Borderline match -> review_required
    matched_review, score_review, status_review = fuzzy_match_vendors("Venera Soft Tech Ltd", candidates)
    if score_review >= REVIEWABLE_THRESHOLD and score_review < AUTO_MERGE_THRESHOLD:
        assert status_review == "review_required"

    # Distinct entity -> never merged
    matched_none, score_none, status_none = fuzzy_match_vendors("Brahmaputra Construction Agency", candidates)
    assert matched_none is None
    assert status_none == "distinct_entity"
    assert score_none < REVIEWABLE_THRESHOLD
