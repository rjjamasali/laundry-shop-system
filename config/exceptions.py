"""Consistent JSON error envelope for all API exceptions."""

from rest_framework import status
from rest_framework.views import exception_handler

DEFAULT_MESSAGES = {
    status.HTTP_400_BAD_REQUEST: "Validation failed.",
    status.HTTP_401_UNAUTHORIZED: "Authentication credentials were not provided or are invalid.",
    status.HTTP_403_FORBIDDEN: "You do not have permission to perform this action.",
    status.HTTP_404_NOT_FOUND: "The requested resource was not found.",
    status.HTTP_405_METHOD_NOT_ALLOWED: "This method is not allowed for the requested resource.",
    status.HTTP_409_CONFLICT: "The request conflicts with the current state of the resource.",
    status.HTTP_429_TOO_MANY_REQUESTS: "Too many requests. Please try again later.",
    status.HTTP_500_INTERNAL_SERVER_ERROR: "An unexpected server error occurred.",
}


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is None:
        return None

    detail = response.data
    message = DEFAULT_MESSAGES.get(response.status_code, "Request failed.")

    if isinstance(detail, dict) and isinstance(detail.get("detail"), str):
        message = detail["detail"]
    elif isinstance(detail, list) and detail and isinstance(detail[0], str):
        message = detail[0]

    response.data = {
        "success": False,
        "status_code": response.status_code,
        "message": message,
        "errors": detail,
    }
    return response
