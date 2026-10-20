"""
config.py
---------
Central configuration loader and schema validator for the AI Public Procurement
Auditor pipeline.

Reads config/pipeline.yaml and produces strongly-typed, validated configuration
objects used across cleaning, feature engineering, model training, scoring,
SHAP explainability, and evaluation.
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, List
import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = REPO_ROOT / "config" / "pipeline.yaml"


@dataclass
class PathsConfig:
    raw_dir: Path
    processed_dir: Path
    scored_dir: Path
    models_dir: Path
    outputs_dir: Path
    labels_dir: Path


@dataclass
class StatutoryThresholds:
    standard_window_days: int = 30
    short_window_days: int = 14
    extremely_short_window_days: int = 3
    short_duration_days: int = 30
    high_value_threshold_inr: float = 50_000_000.0
    rushed_window_days: float = 7.0
    abnormally_long_window_days: float = 180.0
    weekend_day_index: int = 5


@dataclass
class ContractSplittingConfig:
    rolling_windows_days: List[int] = field(default_factory=lambda: [30, 60])
    window_days: int = 14
    proximity_margin_pct: float = 0.10
    thresholds: List[float] = field(
        default_factory=lambda: [
            500000.0, 1000000.0, 2500000.0, 5000000.0,
            10000000.0, 50000000.0, 100000000.0
        ]
    )


@dataclass
class BenfordConfig:
    significance_alpha: float = 0.05
    min_sample_size: int = 50


@dataclass
class FeaturesConfig:
    statutory: StatutoryThresholds
    contract_splitting: ContractSplittingConfig
    benford: BenfordConfig
    post_opening_stages: List[str]


@dataclass
class IsolationForestConfig:
    contamination: float = 0.05
    n_estimators: int = 200
    max_samples: Any = "auto"
    random_state: int = 42


@dataclass
class ModelConfig:
    isolation_forest: IsolationForestConfig


@dataclass
class ShapConfig:
    top_n_drivers: int = 3
    batch_size: int = 5000


@dataclass
class ScoringWeights:
    model: float = 0.35
    procurement: float = 0.25
    timing: float = 0.20
    forensic: float = 0.20


@dataclass
class CompetitionRules:
    single_bidder: float = 35.0
    zero_bidder: float = 45.0
    high_value_single_bidder: float = 25.0
    method_risk_weight: float = 20.0


@dataclass
class TimingRules:
    extremely_short_submission: float = 50.0
    rushed_submission: float = 30.0
    date_inversion: float = 30.0
    published_weekend: float = 20.0
    abnormally_long_window: float = 15.0


@dataclass
class ForensicRules:
    benford_anomaly: float = 40.0
    splitting_risk: float = 45.0
    buyer_zscore_high: float = 20.0
    category_zscore_high: float = 15.0
    buyer_zscore_cutoff: float = 2.0
    category_zscore_cutoff: float = 2.5


@dataclass
class ScoringRules:
    competition: CompetitionRules
    timing: TimingRules
    forensic: ForensicRules


@dataclass
class RiskBands:
    critical_cutoff: float = 75.0
    high_cutoff: float = 55.0
    medium_cutoff: float = 30.0


@dataclass
class ScoringConfig:
    weights: ScoringWeights
    rules: ScoringRules
    risk_bands: RiskBands


@dataclass
class EvaluationConfig:
    stability_seeds: List[int] = field(default_factory=lambda: [42, 123, 999])
    top_k_stability: int = 100
    drift_psi_threshold: float = 0.25
    drift_ks_threshold: float = 0.05
    labels_file: Path = field(default_factory=lambda: REPO_ROOT / "data" / "labels" / "known_cases.csv")


@dataclass
class PipelineConfig:
    paths: PathsConfig
    features: FeaturesConfig
    model: ModelConfig
    shap: ShapConfig
    scoring: ScoringConfig
    evaluation: EvaluationConfig


def _validate_config(cfg: PipelineConfig) -> None:
    """Validate cross-field logic and statutory ranges."""
    # 1. Weights must sum to 1.0
    weights_sum = (
        cfg.scoring.weights.model
        + cfg.scoring.weights.procurement
        + cfg.scoring.weights.timing
        + cfg.scoring.weights.forensic
    )
    if abs(weights_sum - 1.0) > 1e-5:
        raise ValueError(f"Scoring weights must sum to 1.0, got {weights_sum:.4f}")

    # 2. Statutory submission windows ordering
    stat = cfg.features.statutory
    if not (0 < stat.extremely_short_window_days < stat.short_window_days < stat.standard_window_days):
        raise ValueError(
            "Statutory window days must satisfy: 0 < extremely_short < short < standard, "
            f"got {stat.extremely_short_window_days}, {stat.short_window_days}, {stat.standard_window_days}"
        )

    # 3. Model contamination in valid probability range
    contam = cfg.model.isolation_forest.contamination
    if not (0.0 < contam < 0.5):
        raise ValueError(f"Isolation Forest contamination must be in (0.0, 0.5), got {contam}")

    # 4. Risk bands ordering
    rb = cfg.scoring.risk_bands
    if not (0.0 < rb.medium_cutoff < rb.high_cutoff < rb.critical_cutoff <= 100.0):
        raise ValueError(
            f"Risk bands must satisfy 0 < medium < high < critical <= 100, "
            f"got {rb.medium_cutoff}, {rb.high_cutoff}, {rb.critical_cutoff}"
        )


def load_pipeline_config(config_path: str | Path | None = None) -> PipelineConfig:
    """Load, parse, and validate pipeline configuration from YAML file."""
    path = Path(config_path) if config_path else DEFAULT_CONFIG_PATH
    if not path.is_absolute():
        path = REPO_ROOT / path

    if not path.exists():
        raise FileNotFoundError(f"Configuration file not found: {path}")

    with open(path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)

    paths_raw = data.get("paths", {})
    paths = PathsConfig(
        raw_dir=REPO_ROOT / paths_raw.get("raw_dir", "data/raw"),
        processed_dir=REPO_ROOT / paths_raw.get("processed_dir", "data/processed"),
        scored_dir=REPO_ROOT / paths_raw.get("scored_dir", "data/scored"),
        models_dir=REPO_ROOT / paths_raw.get("models_dir", "models"),
        outputs_dir=REPO_ROOT / paths_raw.get("outputs_dir", "outputs"),
        labels_dir=REPO_ROOT / paths_raw.get("labels_dir", "data/labels"),
    )

    feat_raw = data.get("features", {})
    stat_raw = feat_raw.get("statutory", {})
    statutory = StatutoryThresholds(
        standard_window_days=int(stat_raw.get("standard_window_days", 30)),
        short_window_days=int(stat_raw.get("short_window_days", 14)),
        extremely_short_window_days=int(stat_raw.get("extremely_short_window_days", 3)),
        short_duration_days=int(stat_raw.get("short_duration_days", 30)),
        high_value_threshold_inr=float(stat_raw.get("high_value_threshold_inr", 50000000.0)),
        rushed_window_days=float(stat_raw.get("rushed_window_days", 7.0)),
        abnormally_long_window_days=float(stat_raw.get("abnormally_long_window_days", 180.0)),
        weekend_day_index=int(stat_raw.get("weekend_day_index", 5)),
    )

    split_raw = feat_raw.get("contract_splitting", {})
    contract_splitting = ContractSplittingConfig(
        rolling_windows_days=split_raw.get("rolling_windows_days", [30, 60]),
        window_days=int(split_raw.get("window_days", 14)),
        proximity_margin_pct=float(split_raw.get("proximity_margin_pct", 0.10)),
        thresholds=[float(x) for x in split_raw.get("thresholds", [])],
    )

    benford_raw = feat_raw.get("benford", {})
    benford = BenfordConfig(
        significance_alpha=float(benford_raw.get("significance_alpha", 0.05)),
        min_sample_size=int(benford_raw.get("min_sample_size", 50)),
    )

    post_opening_stages = feat_raw.get("post_opening_stages", [])

    features = FeaturesConfig(
        statutory=statutory,
        contract_splitting=contract_splitting,
        benford=benford,
        post_opening_stages=post_opening_stages,
    )

    model_raw = data.get("model", {})
    if_raw = model_raw.get("isolation_forest", {})
    model = ModelConfig(
        isolation_forest=IsolationForestConfig(
            contamination=float(if_raw.get("contamination", 0.05)),
            n_estimators=int(if_raw.get("n_estimators", 200)),
            max_samples=if_raw.get("max_samples", "auto"),
            random_state=int(if_raw.get("random_state", 42)),
        )
    )

    shap_raw = data.get("shap", {})
    shap_cfg = ShapConfig(
        top_n_drivers=int(shap_raw.get("top_n_drivers", 3)),
        batch_size=int(shap_raw.get("batch_size", 5000)),
    )

    score_raw = data.get("scoring", {})
    weights_raw = score_raw.get("weights", {})
    weights = ScoringWeights(
        model=float(weights_raw.get("model", 0.35)),
        procurement=float(weights_raw.get("procurement", 0.25)),
        timing=float(weights_raw.get("timing", 0.20)),
        forensic=float(weights_raw.get("forensic", 0.20)),
    )

    rules_raw = score_raw.get("rules", {})
    comp_rules_raw = rules_raw.get("competition", {})
    comp_rules = CompetitionRules(
        single_bidder=float(comp_rules_raw.get("single_bidder", 35.0)),
        zero_bidder=float(comp_rules_raw.get("zero_bidder", 45.0)),
        high_value_single_bidder=float(comp_rules_raw.get("high_value_single_bidder", 25.0)),
        method_risk_weight=float(comp_rules_raw.get("method_risk_weight", 20.0)),
    )

    timing_rules_raw = rules_raw.get("timing", {})
    timing_rules = TimingRules(
        extremely_short_submission=float(timing_rules_raw.get("extremely_short_submission", 50.0)),
        rushed_submission=float(timing_rules_raw.get("rushed_submission", 30.0)),
        date_inversion=float(timing_rules_raw.get("date_inversion", 30.0)),
        published_weekend=float(timing_rules_raw.get("published_weekend", 20.0)),
        abnormally_long_window=float(timing_rules_raw.get("abnormally_long_window", 15.0)),
    )

    forensic_rules_raw = rules_raw.get("forensic", {})
    forensic_rules = ForensicRules(
        benford_anomaly=float(forensic_rules_raw.get("benford_anomaly", 40.0)),
        splitting_risk=float(forensic_rules_raw.get("splitting_risk", 45.0)),
        buyer_zscore_high=float(forensic_rules_raw.get("buyer_zscore_high", 20.0)),
        category_zscore_high=float(forensic_rules_raw.get("category_zscore_high", 15.0)),
        buyer_zscore_cutoff=float(forensic_rules_raw.get("buyer_zscore_cutoff", 2.0)),
        category_zscore_cutoff=float(forensic_rules_raw.get("category_zscore_cutoff", 2.5)),
    )

    scoring_rules = ScoringRules(
        competition=comp_rules,
        timing=timing_rules,
        forensic=forensic_rules,
    )

    bands_raw = score_raw.get("risk_bands", {})
    risk_bands = RiskBands(
        critical_cutoff=float(bands_raw.get("critical_cutoff", 75.0)),
        high_cutoff=float(bands_raw.get("high_cutoff", 55.0)),
        medium_cutoff=float(bands_raw.get("medium_cutoff", 30.0)),
    )

    scoring = ScoringConfig(
        weights=weights,
        rules=scoring_rules,
        risk_bands=risk_bands,
    )

    eval_raw = data.get("evaluation", {})
    evaluation = EvaluationConfig(
        stability_seeds=[int(s) for s in eval_raw.get("stability_seeds", [42, 123, 999])],
        top_k_stability=int(eval_raw.get("top_k_stability", 100)),
        drift_psi_threshold=float(eval_raw.get("drift_psi_threshold", 0.25)),
        drift_ks_threshold=float(eval_raw.get("drift_ks_threshold", 0.05)),
        labels_file=REPO_ROOT / eval_raw.get("labels_file", "data/labels/known_cases.csv"),
    )

    cfg = PipelineConfig(
        paths=paths,
        features=features,
        model=model,
        shap=shap_cfg,
        scoring=scoring,
        evaluation=evaluation,
    )

    _validate_config(cfg)
    return cfg


# Module-level default singleton
config = load_pipeline_config()
