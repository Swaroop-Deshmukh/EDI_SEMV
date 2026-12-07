"""currency.py
-----------
Official RBI/FBIL historical exchange rate resolution module for converting
foreign-currency contract awards (e.g. World Bank USD) to Indian Rupees (INR).
"""

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Optional

import pandas as pd

from src.logger import get_logger

logger = get_logger("currency")

REFERENCE_RATES_FILE = Path("data/reference/usd_inr_exchange_rates.csv")
DEFAULT_USD_TO_INR = 83.50  # Conservative benchmark fallback


@lru_cache(maxsize=1)
def load_exchange_rate_table(filepath: Optional[Path] = None) -> Dict[int, float]:
    """Load historical USD/INR reference exchange rates by calendar year."""
    csv_path = filepath or REFERENCE_RATES_FILE
    rates_map: Dict[int, float] = {}

    if csv_path.exists():
        try:
            df = pd.read_csv(csv_path)
            for _, row in df.iterrows():
                try:
                    yr = int(row["year"])
                    rate = float(row["rate_inr_per_usd"])
                    rates_map[yr] = rate
                except (ValueError, KeyError, TypeError):
                    continue
            logger.info("Loaded %d historical exchange rates from %s", len(rates_map), csv_path)
            return rates_map
        except Exception as e:
            logger.warning("Failed to load exchange rates from %s: %s. Using defaults.", csv_path, e)

    # Embedded fallback table from RBI / FBIL annual average reference rates
    return {
        2016: 67.20,
        2017: 65.12,
        2018: 68.39,
        2019: 70.42,
        2020: 74.13,
        2021: 73.92,
        2022: 78.60,
        2023: 82.58,
        2024: 83.45,
        2025: 84.80,
        2026: 85.50,
    }


def get_usd_to_inr_rate(date_or_year: Any) -> float:
    """Resolve the appropriate USD to INR exchange rate based on signing date or year.

    Args:
        date_or_year: A datetime, date string (e.g. '2021-04-15' or '04/15/2021'),
                      integer year, or None.

    Returns:
        Historical exchange rate (INR per USD).
    """
    if date_or_year is None or pd.isna(date_or_year):
        return DEFAULT_USD_TO_INR

    year: Optional[int] = None
    if isinstance(date_or_year, (int, float)):
        try:
            year = int(date_or_year)
        except (ValueError, TypeError):
            year = None
    else:
        try:
            parsed = pd.to_datetime(date_or_year, errors="coerce")
            if pd.notna(parsed):
                year = int(parsed.year)
        except Exception:
            year = None

    rates = load_exchange_rate_table()
    if year and year in rates:
        return rates[year]

    return DEFAULT_USD_TO_INR
