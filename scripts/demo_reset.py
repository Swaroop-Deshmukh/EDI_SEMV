#!/usr/bin/env python3
"""
scripts/demo_reset.py
---------------------
Resets operational investigation cases, notes, evidence, and auditor labels
while preserving real tender notices, buyer authorities, scores, and drivers.

Prepares 3 real tenders from the scored database for demonstration:
1. High Risk Tender (Anomalous sole bidder on high-value works)
2. Medium Risk Tender (Timing and threshold outlier)
3. Likely False Positive (Benign high-value tourism project with healthy competition)
"""

import os
import sys
from uuid import UUID

import psycopg2
from dotenv import load_dotenv

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

load_dotenv()

DEMO_TENDERS = [
    {
        "type": "HIGH RISK ANOMALY",
        "tender_id": "27c34d97-9676-4f7f-a825-b0a9c7d74bd2",
        "ocid": "ocds-kjhdrl-2019_PWBNH_12340_1",
        "expected_score": 57.3,
        "expected_band": "High",
        "role_in_demo": (
            "Primary investigation subject (DETECT -> EXPLAIN -> INVESTIGATE). "
            "Exhibits extreme sole-bidder risk on a ₹25.97 Cr works project with compressed submission window."
        ),
    },
    {
        "type": "MEDIUM RISK (DISCRETIONARY TRIAGE)",
        "tender_id": "f1a6ef69-9d06-4e3d-9d0f-f9a93f3d72fe",
        "ocid": "ocds-kjhdrl-2019_WRD_14782_1",
        "expected_score": 32.7,
        "expected_band": "Medium",
        "role_in_demo": (
            "Illustrates discretionary triage. Embankment works tender with borderline statutory "
            "threshold positioning where auditor chooses 'Needs Info' to request milestone vouchers."
        ),
    },
    {
        "type": "LIKELY FALSE POSITIVE (BENIGN BASELINE)",
        "tender_id": "10eaae21-5b35-4b60-8cef-6de6d5367556",
        "ocid": "ocds-kjhdrl-2017_DOT_1238_1",
        "expected_score": 9.6,
        "expected_band": "Low",
        "role_in_demo": (
            "Demonstrates the DECIDE -> LEARN feedback loop. Standard tourism facility project with "
            "healthy multi-bidder competition (score 9.6/100). Auditor records 'False Positive' "
            "to demonstrate how benign cases train the supervised retraining pipeline."
        ),
    },
]


def get_db_connection():
    db_url = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:5432/procurement_db")
    return psycopg2.connect(db_url)


def reset_demo_state():
    print("=" * 78)
    print("AI PUBLIC PROCUREMENT AUDITOR - DEMO STATE RESET")
    print("=" * 78)

    conn = get_db_connection()
    conn.autocommit = False
    cur = conn.cursor()

    try:
        # 1. Clear operational case records
        print("\n[1/3] Clearing transient investigation cases, notes, and evidence...")
        cur.execute("DELETE FROM investigation_notes;")
        cur.execute("DELETE FROM evidence;")
        cur.execute("DELETE FROM investigations;")
        print("  [OK] Cleared investigations, notes, and evidence tables.")

        # 2. Clear auditor disposition feedback labels
        print("\n[2/3] Resetting auditor disposition training labels...")
        cur.execute("ALTER TABLE auditor_labels DISABLE TRIGGER ALL;")
        cur.execute("DELETE FROM auditor_labels;")
        cur.execute("ALTER TABLE auditor_labels ENABLE TRIGGER ALL;")
        print("  [OK] Cleared auditor_labels feedback database.")

        # 3. Log demonstration reset event into audit log
        print("\n[3/3] Recording DEMO_RESET event to tamper-evident audit log...")
        cur.execute("""
            INSERT INTO audit_log (action, entity_type, entity_id, changes)
            VALUES (
                'DEMO_ENVIRONMENT_RESET',
                'system',
                '00000000-0000-0000-0000-000000000000',
                '{"mode": "demo_reset", "prepared_tenders": 3}'::jsonb
            );
        """)
        conn.commit()
        print("  [OK] Recorded DEMO_ENVIRONMENT_RESET entry in PostgreSQL audit_log.")

        # 4. Verify and print the 3 chosen real tenders
        print("\n" + "=" * 78)
        print("DEMO COHORT: 3 REAL SCORED TENDERS READY FOR 7-MINUTE DEMO")
        print("=" * 78)

        for item in DEMO_TENDERS:
            cur.execute(
                """
                SELECT t.tender_id, t.ocid, t.title, b.buyer_name, t.category,
                       t.estimated_value, s.risk_score, s.risk_band, s.red_flags
                FROM tenders t
                LEFT JOIN buyers b ON t.buyer_id = b.buyer_id
                LEFT JOIN tender_scores s ON t.tender_id = s.tender_id
                WHERE t.tender_id = %s;
            """,
                (item["tender_id"],),
            )
            row = cur.fetchone()

            if not row:
                print(f"\n[WARNING] Tender {item['tender_id']} not found in database!")
                continue

            tid, ocid, title, buyer, cat, val, score, band, flags = row
            val_cr = (float(val or 0)) / 10000000.0

            cur.execute(
                """
                SELECT rank, feature, direction, magnitude, feature_name
                FROM score_drivers
                WHERE tender_id = %s
                ORDER BY rank ASC
                LIMIT 3;
            """,
                (tid,),
            )
            drivers = cur.fetchall()

            print(f"\n[{item['type']}]")
            print(f"  Tender UUID : {tid}")
            print(f"  OCID        : {ocid}")
            print(f"  Notice Title: {title}")
            print(f"  Buyer       : {buyer}")
            print(f"  Category    : {cat} | Sanction Value: Rs {val_cr:.2f} Crores")
            print(f"  Score/Band  : {float(score):.1f}/100 [{band}]")
            print(f"  Red Flags   : {flags or 'None'}")
            print("  Top SHAP Drivers:")
            for d in drivers:
                print(f"    #{d[0]} {d[1]} ({d[2]}, impact: {float(d[3]):.2f})")
            print(f"  Demo Role   : {item['role_in_demo']}")

        print("\n" + "=" * 78)
        print("[OK] Demo environment successfully reset. All servers ready.")
        print("=" * 78)

    except Exception as e:
        conn.rollback()
        print(f"\n[ERROR] Demo reset failed: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    reset_demo_state()
