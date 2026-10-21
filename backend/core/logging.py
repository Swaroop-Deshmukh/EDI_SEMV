"""Structured logging configuration for backend."""

import logging
import sys


def setup_logging(level: int = logging.INFO) -> None:
    """Configure structured logging across the application."""
    root_logger = logging.getLogger()
    if not root_logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            fmt="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        root_logger.addHandler(handler)
        root_logger.setLevel(level)


def get_logger(name: str) -> logging.Logger:
    """Return configured logger instance for a given namespace."""
    return logging.getLogger(f"procurement_api.{name}")
