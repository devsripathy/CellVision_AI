"""Domain-specific exceptions for CellVision AI."""


class CellVisionError(Exception):
    """Base exception for scientific pipeline failures."""


class ImageIngestionError(CellVisionError):
    """Raised when an image or sequence fails validation or decoding."""


class InvalidParameterError(CellVisionError):
    """Raised when pipeline parameters are scientifically invalid."""


class DatasetNotFoundError(CellVisionError):
    """Raised when a requested dataset or session cannot be found."""
