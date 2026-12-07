"""
test_config.py
--------------
Unit tests for configuration loading, dataclass hierarchy, and schema validation.
"""

from pathlib import Path

import pytest

from src.config import (
    PipelineConfig,
    RiskBands,
    ScoringWeights,
    StatutoryThresholds,
    _validate_config,
    load_pipeline_config,
)


def test_default_config_loads_and_validates():
    """Verify default pipeline.yaml loads successfully and meets all validation rules."""
    cfg = load_pipeline_config()
    assert isinstance(cfg, PipelineConfig)
    assert (
        pytest.approx(
            cfg.scoring.weights.model
            + cfg.scoring.weights.procurement
            + cfg.scoring.weights.timing
            + cfg.scoring.weights.forensic,
            rel=1e-5,
        )
        == 1.00
    )
    assert (
        0
        < cfg.features.statutory.extremely_short_window_days
        < cfg.features.statutory.short_window_days
        < cfg.features.statutory.standard_window_days
    )
    assert 0.0 < cfg.model.isolation_forest.contamination < 0.5
    assert (
        0.0
        < cfg.scoring.risk_bands.medium_cutoff
        < cfg.scoring.risk_bands.high_cutoff
        < cfg.scoring.risk_bands.critical_cutoff
        <= 100.0
    )


def test_config_rejects_invalid_weights():
    """Verify validation fails if weights do not sum to 1.0."""
    cfg = load_pipeline_config()
    cfg.scoring.weights.model = 0.50  # Sum will be 1.15

    with pytest.raises(ValueError, match="Scoring weights must sum to 1.0"):
        _validate_config(cfg)


def test_config_rejects_inverted_submission_windows():
    """Verify validation fails if window days ordering is broken."""
    cfg = load_pipeline_config()
    cfg.features.statutory.extremely_short_window_days = 20  # Breaks extremely_short < short (14)

    with pytest.raises(ValueError, match="Statutory window days must satisfy"):
        _validate_config(cfg)


def test_config_rejects_invalid_contamination():
    """Verify validation fails if Isolation Forest contamination is out of bounds."""
    cfg = load_pipeline_config()
    cfg.model.isolation_forest.contamination = 0.8  # > 0.5

    with pytest.raises(ValueError, match="Isolation Forest contamination must be in"):
        _validate_config(cfg)


def test_config_rejects_inverted_risk_bands():
    """Verify validation fails if risk band cutoffs are inverted."""
    cfg = load_pipeline_config()
    cfg.scoring.risk_bands.medium_cutoff = 80.0  # > high (55.0)

    with pytest.raises(ValueError, match="Risk bands must satisfy"):
        _validate_config(cfg)
