"""
test_tender_award_linker.py
---------------------------
Unit tests for cross-dataset tender-to-award linkage engine and edge cases.
"""

import pandas as pd
import pytest

from src.features.tender_award_linker import (
    TenderAwardLinker,
    clean_ref_token,
    extract_step_id,
)


def test_clean_ref_token_edge_cases():
    """Verify alphanumeric token cleaning strips hyphens, spaces, and punctuation."""
    assert clean_ref_token("IN-AS-CFMS-196778-NC-RFB") == "INASCFMS196778NCRFB"
    assert clean_ref_token("IN-ASSAM -271212-GO-RFB") == "INASSAM271212GORFB"
    assert clean_ref_token("Lot-3 NHP-2021-2022-AS-581436") == "LOT3NHP20212022AS581436"
    assert clean_ref_token(None) == ""
    assert clean_ref_token("") == ""


def test_extract_step_id():
    """Verify regex extraction of 5 to 7 digit STEP procurement tracking numbers."""
    assert extract_step_id("IN-AS-CFMS-196778-NC-RFB") == "196778"
    assert extract_step_id("IN-IWT-217815-CW-RFB02") == "217815"
    assert extract_step_id("SALT TESTING KIT-174064") == "174064"
    assert extract_step_id("No digits here") is None
    assert extract_step_id(None) is None


def test_linker_deterministic_exact_and_tokenized():
    """Verify linker connects tenders and awards across exact and alphanumeric tiers."""
    tenders_data = pd.DataFrame(
        [
            {
                "tender_id": "T-1001",
                "ocid": "ocds-kjhdrl-1001",
                "source_tender_id": "2020_IWT_1",
                "title": "Supply of GPS AIS 140 devices",
                "external_reference": "IN-IWT-245194-GO-RFQ",
                "estimated_value": 650000.0,
                "buyer_name": "Transport Department",
            },
            {
                "tender_id": "T-1002",
                "ocid": "ocds-kjhdrl-1002",
                "source_tender_id": "2021_CFMS_2",
                "title": "Network hardware for DoAT",
                "external_reference": "IN-ASSAM-271212-GO-RFB",
                "estimated_value": 1500000.0,
                "buyer_name": "Finance Department",
            },
            {
                "tender_id": "T-1003",
                "ocid": "ocds-kjhdrl-1003",
                "source_tender_id": "2021_IWT_3",
                "title": "Retrofitting of 10 Vessels",
                "external_reference": "IN-IWT-217815-CW-RFB",
                "estimated_value": 25000000.0,
                "buyer_name": "Transport Department",
            },
        ]
    )

    awards_data = pd.DataFrame(
        [
            {
                "Borrower Contract Reference Number": "IN-IWT-245194-GO-RFQ",
                "Supplier": "Venera Softwares Pvt Ltd",
                "Supplier Contract Amount (USD)": 7800.59,
                "Contract Description": "Supply and installation of AIS 140 GPS",
                "Contract Signing Date": "2021-08-15",
                "Supplier Country / Economy": "India",
            },
            {
                # Notice the space before hyphen - tokenized match
                "Borrower Contract Reference Number": "IN-ASSAM -271212-GO-RFB",
                "Supplier": "Garima Associates",
                "Supplier Contract Amount (USD)": 19724.96,
                "Contract Description": "Network hardware supply",
                "Contract Signing Date": "2021-09-10",
                "Supplier Country / Economy": "India",
            },
            {
                # Notice lot split suffix 02 - step id match
                "Borrower Contract Reference Number": "IN-IWT-217815-CW-RFB02",
                "Supplier": "Kibbutz Associates",
                "Supplier Contract Amount (USD)": 277456.43,
                "Contract Description": "Vessel retrofitting lot 2",
                "Contract Signing Date": "2021-11-20",
                "Supplier Country / Economy": "India",
            },
            {
                # Unmatched award
                "Borrower Contract Reference Number": "IN-UNMATCHED-999999-GO-RFQ",
                "Supplier": "Unknown Corp",
                "Supplier Contract Amount (USD)": 50000.0,
                "Contract Description": "Unmatched project in another state",
                "Contract Signing Date": "2022-01-01",
                "Supplier Country / Economy": "India",
            },
        ]
    )

    linker = TenderAwardLinker(tenders_data, awards_data)
    matched_df = linker.link_awards()

    assert len(matched_df) == 3

    # Check Tier 1
    t1 = matched_df[matched_df["award_reference"] == "IN-IWT-245194-GO-RFQ"].iloc[0]
    assert t1["match_tier"] == "deterministic_exact"
    assert t1["tender_id"] == "T-1001"
    assert t1["supplier_normalized"] == "VENERA SOFTWARES PVT LTD"

    # Check Tier 2
    t2 = matched_df[matched_df["award_reference"] == "IN-ASSAM -271212-GO-RFB"].iloc[0]
    assert t2["match_tier"] == "deterministic_tokenized"
    assert t2["tender_id"] == "T-1002"

    # Check Tier 3
    t3 = matched_df[matched_df["award_reference"] == "IN-IWT-217815-CW-RFB02"].iloc[0]
    assert t3["match_tier"] == "step_id_token"
    assert t3["tender_id"] == "T-1003"
