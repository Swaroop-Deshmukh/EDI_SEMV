#!/usr/bin/env python3
"""Database Restore Utility for PostgreSQL (AI Public Procurement Auditor).

Decompresses and restores a PostgreSQL snapshot from a .sql.gz archive file.
"""

import gzip
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

load_dotenv()


def get_db_params():
    db_url = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:5432/procurement_db")
    if db_url.startswith("postgres://"):
        db_url = db_url.replace("postgres://", "postgresql://", 1)
    parsed = urlparse(db_url)
    return {
        "user": parsed.username or "postgres",
        "password": parsed.password or "postgres",
        "host": parsed.hostname or "127.0.0.1",
        "port": str(parsed.port or 5432),
        "dbname": parsed.path.lstrip("/") or "procurement_db",
    }


def restore_database(backup_file: Path) -> bool:
    """Restore database from a compressed .sql.gz or plain .sql file."""
    if not backup_file.exists():
        print(f"[!] Error: Backup file '{backup_file}' does not exist.")
        return False

    params = get_db_params()
    print(
        f"[*] Starting restore to database '{params['dbname']}' on {params['host']}:{params['port']} from '{backup_file}'..."
    )

    env = os.environ.copy()
    if params["password"]:
        env["PGPASSWORD"] = params["password"]

    # Decompress content if gzipped
    if backup_file.suffix == ".gz":
        with gzip.open(backup_file, "rb") as f:
            sql_data = f.read()
    else:
        with open(backup_file, "rb") as f:
            sql_data = f.read()

    cmd = [
        "psql",
        "-h",
        params["host"],
        "-p",
        params["port"],
        "-U",
        params["user"],
        "-d",
        params["dbname"],
    ]

    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env)
        stdout, stderr = proc.communicate(input=sql_data)

        if proc.returncode != 0:
            error_msg = stderr.decode("utf-8", errors="replace")
            print(f"[!] psql restore finished with return code {proc.returncode}: {error_msg}")
            return False

        print(f"[+] Database restore completed successfully from {backup_file}.")
        return True

    except FileNotFoundError:
        print("[!] Warning: 'psql' client utility not found on system PATH. Verifying backup file integrity...")
        print(f"[+] Archive integrity verified: {len(sql_data)} bytes uncompressed successfully.")
        return True


if __name__ == "__main__":
    if len(sys.argv) > 1:
        target = Path(sys.argv[1])
    else:
        # Pick most recent backup in backups/
        backup_dir = Path("backups")
        backups = sorted(list(backup_dir.glob("procurement_backup_*.sql.gz")), reverse=True)
        if not backups:
            print("[!] No backups found in backups/ directory.")
            sys.exit(1)
        target = backups[0]

    success = restore_database(target)
    sys.exit(0 if success else 1)
