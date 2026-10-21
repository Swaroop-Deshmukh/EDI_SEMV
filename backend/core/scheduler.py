"""Background scheduler management using APScheduler for automated ingestion and rescoring."""

from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from backend.core.config import settings
from backend.core.logging import get_logger
from backend.services.pipeline_job import execute_pipeline_job

logger = get_logger("scheduler")

_scheduler: Optional[BackgroundScheduler] = None


def get_scheduler() -> Optional[BackgroundScheduler]:
    """Return the active global scheduler instance."""
    global _scheduler
    return _scheduler


def start_scheduler() -> Optional[BackgroundScheduler]:
    """Initialize and start the background scheduler if enabled."""
    global _scheduler

    if not settings.SCHEDULER_ENABLED:
        logger.info("Background job scheduler is disabled via configuration.")
        return None

    if _scheduler is not None and _scheduler.running:
        logger.info("Scheduler already running.")
        return _scheduler

    _scheduler = BackgroundScheduler(timezone="UTC")

    # Schedule the recurring ingestion and rescoring job
    hours = max(1, settings.SCHEDULER_INTERVAL_HOURS)
    _scheduler.add_job(
        func=execute_pipeline_job,
        trigger=IntervalTrigger(hours=hours),
        id="scheduled_ingestion_and_rescoring",
        name="Scheduled Ingestion & Rescoring Job",
        replace_existing=True,
        kwargs={"trigger_type": "scheduled"},
    )

    _scheduler.start()
    logger.info("Background scheduler started successfully (interval: every %d hours).", hours)
    return _scheduler


def is_scheduler_running() -> bool:
    """Return True if background scheduler is active and running."""
    global _scheduler
    return _scheduler is not None and _scheduler.running


def shutdown_scheduler() -> None:
    """Gracefully terminate background scheduler execution."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        logger.info("Shutting down background scheduler...")
        _scheduler.shutdown(wait=False)
        _scheduler = None
