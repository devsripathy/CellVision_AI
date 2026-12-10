"""Structured logging setup for CellVision AI."""

import logging
import sys


def configure_logging(level: int = logging.INFO) -> logging.Logger:
    """Configure consistent application-wide logging."""
    logger = logging.getLogger("cellvision")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
    logger.setLevel(level)
    return logger
