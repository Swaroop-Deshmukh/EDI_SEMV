"""load_test.py
------------
API Load Testing and Query Performance Benchmarking Suite.

Executes benchmarking against the full 34,232 dataset in PostgreSQL:
1. Measures response latency distribution: p50, p95, p99, mean, min, max per endpoint.
2. Measures throughput (Requests Per Second).
3. Connects directly to PostgreSQL to run EXPLAIN (ANALYZE, BUFFERS) on slowest underlying queries.
4. Outputs comprehensive report to outputs/load_test_benchmark_report.json.
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

# Ensure repository root is on sys.path
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import numpy as np
import psycopg2
from fastapi.testclient import TestClient

from backend.core.auth import get_auth_provider
from backend.core.config import settings
from backend.db.session import get_engine_url
from backend.main import app


def run_load_test(num_requests_per_endpoint: int = 50) -> Dict[str, Any]:
    """Execute in-process benchmark on all primary API routes against the full PostgreSQL dataset."""
    settings.RATE_LIMIT_ENABLED = False
    client = TestClient(app)

    provider = get_auth_provider()
    token = provider.issue_token(
        {"sub": "33333333-3333-3333-3333-333333333333", "role": "auditor", "email": "auditor@assam.gov.in"}
    )
    headers = {"Authorization": f"Bearer {token}"}

    # Fetch a real tender ID from DB
    conn = psycopg2.connect(get_engine_url())
    with conn.cursor() as cur:
        cur.execute("SELECT tender_id FROM tenders LIMIT 5;")
        tender_ids = [str(r[0]) for r in cur.fetchall()]
    conn.close()

    sample_tender_id = tender_ids[0] if tender_ids else "00000000-0000-0000-0000-000000000000"

    endpoints = [
        ("GET /api/v1/stats/overview", "/api/v1/stats/overview"),
        ("GET /api/v1/tenders (page 1)", "/api/v1/tenders?page=1&page_size=20"),
        ("GET /api/v1/tenders (filtered High)", "/api/v1/tenders?page=1&page_size=20&risk_band=High"),
        ("GET /api/v1/tenders/{id}", f"/api/v1/tenders/{sample_tender_id}"),
        ("GET /api/v1/buyers", "/api/v1/buyers?page=1&page_size=20"),
        ("GET /api/v1/network", "/api/v1/network"),
        ("GET /api/v1/labels/stats", "/api/v1/labels/stats"),
        ("GET /api/v1/labels/export", "/api/v1/labels/export?format=json"),
    ]

    report: Dict[str, Any] = {}
    print(f"\nRunning load test benchmark ({num_requests_per_endpoint} iterations per endpoint)...")

    for name, path in endpoints:
        latencies_ms: List[float] = []
        errors = 0

        # Warm-up request
        client.get(path, headers=headers)

        start_time = time.perf_counter()
        for _ in range(num_requests_per_endpoint):
            req_start = time.perf_counter()
            res = client.get(path, headers=headers)
            req_dur = (time.perf_counter() - req_start) * 1000.0  # ms
            latencies_ms.append(req_dur)
            if res.status_code >= 400:
                errors += 1

        total_dur_s = time.perf_counter() - start_time
        rps = round(num_requests_per_endpoint / total_dur_s, 2)

        arr = np.array(latencies_ms)
        p50 = float(np.percentile(arr, 50))
        p95 = float(np.percentile(arr, 95))
        p99 = float(np.percentile(arr, 99))
        mean = float(np.mean(arr))
        min_lat = float(np.min(arr))
        max_lat = float(np.max(arr))

        report[name] = {
            "requests": num_requests_per_endpoint,
            "errors": errors,
            "rps": rps,
            "p50_ms": round(p50, 2),
            "p95_ms": round(p95, 2),
            "p99_ms": round(p99, 2),
            "mean_ms": round(mean, 2),
            "min_ms": round(min_lat, 2),
            "max_ms": round(max_lat, 2),
        }

    return report


def get_query_explain_plans() -> Dict[str, str]:
    """Execute EXPLAIN (ANALYZE, BUFFERS) on primary database queries against the full 34,232 dataset."""
    conn = psycopg2.connect(get_engine_url())
    explain_plans: Dict[str, str] = {}

    queries = {
        "Query 1: Tenders List with Join and Paging (34,232 rows)": """
            EXPLAIN (ANALYZE, COSTS, BUFFERS)
            SELECT t.tender_id, t.ocid, t.title, t.estimated_value, b.buyer_name, s.risk_score, s.risk_band
            FROM tenders t
            LEFT JOIN buyers b ON t.buyer_id = b.buyer_id
            LEFT JOIN tender_scores s ON t.tender_id = s.tender_id
            ORDER BY t.date_published DESC NULLS LAST
            LIMIT 20 OFFSET 0;
        """,
        "Query 2: High Risk Works Filter with Score Band": """
            EXPLAIN (ANALYZE, COSTS, BUFFERS)
            SELECT t.tender_id, t.title, t.category, s.risk_score, s.risk_band
            FROM tenders t
            JOIN tender_scores s ON t.tender_id = s.tender_id
            WHERE t.category = 'Works' AND s.risk_band = 'High'
            ORDER BY s.risk_score DESC
            LIMIT 20;
        """,
        "Query 3: Single Tender Score Drivers Detail": """
            EXPLAIN (ANALYZE, COSTS, BUFFERS)
            SELECT sd.driver_id, sd.feature_name, sd.magnitude, sd.direction
            FROM score_drivers sd
            WHERE sd.tender_id = (SELECT tender_id FROM tenders LIMIT 1);
        """,
        "Query 4: Stats Risk Band Distribution Aggregation": """
            EXPLAIN (ANALYZE, COSTS, BUFFERS)
            SELECT risk_band, count(*), round(avg(risk_score)::numeric, 2)
            FROM tender_scores
            GROUP BY risk_band;
        """,
        "Query 5: Full-Text Search on Title & Description": """
            EXPLAIN (ANALYZE, COSTS, BUFFERS)
            SELECT tender_id, title
            FROM tenders
            WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
                  @@ plainto_tsquery('english', 'bridge construction')
            LIMIT 20;
        """,
    }

    with conn.cursor() as cur:
        for title, qry in queries.items():
            try:
                cur.execute(qry)
                lines = [r[0] for r in cur.fetchall()]
                explain_plans[title] = "\n".join(lines)
            except Exception as e:
                explain_plans[title] = f"EXPLAIN failed: {e}"
                conn.rollback()

    conn.close()
    return explain_plans


def main():
    parser = argparse.ArgumentParser(description="API Load Tester and PostgreSQL Query Analyzer")
    parser.add_argument("--iterations", type=int, default=50, help="Requests per endpoint")
    args = parser.parse_args()

    metrics = run_load_test(num_requests_per_endpoint=args.iterations)

    print("\n" + "=" * 95)
    print("API LOAD TEST LATENCY BENCHMARK REPORT (FULL 34,232 DATASET)")
    print("=" * 95)
    print(
        f"{'Endpoint':<36} | {'RPS':<6} | {'p50 (ms)':<8} | {'p95 (ms)':<8} | {'p99 (ms)':<8} | {'Mean (ms)':<9} | {'Errors'}"
    )
    print("-" * 95)
    for ep, data in metrics.items():
        print(
            f"{ep:<36} | {data['rps']:<6.1f} | {data['p50_ms']:<8.2f} | {data['p95_ms']:<8.2f} | "
            f"{data['p99_ms']:<8.2f} | {data['mean_ms']:<9.2f} | {data['errors']}"
        )
    print("=" * 95)

    print("\n" + "=" * 95)
    print("POSTGRESQL QUERY EXPLAIN ANALYZE EXECUTION PLANS")
    print("=" * 95)
    plans = get_query_explain_plans()
    for qtitle, plan in plans.items():
        print(f"\n--- {qtitle} ---")
        print(plan)

    # Save results to JSON artifact
    out_file = "outputs/load_test_benchmark_report.json"
    os.makedirs("outputs", exist_ok=True)
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump({"metrics": metrics, "explain_plans": plans}, f, indent=2)
    print(f"\nFull load test and EXPLAIN report persisted to {out_file}")


if __name__ == "__main__":
    main()
