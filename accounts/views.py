"""Authentication and account endpoints."""

from django.contrib.auth import get_user_model, logout as django_logout
from django.utils import timezone
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import generics, status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    UserSerializer,
)

User = get_user_model()


def _token_for(user):
    token, _ = Token.objects.get_or_create(user=user)
    return token


class RegisterView(APIView):
    """Register a new customer account and return an auth token."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token = _token_for(user)
        return Response(
            {
                "success": True,
                "message": "Account created successfully.",
                "token": token.key,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate with username/password and return an auth token."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @swagger_auto_schema(
        operation_summary="Login",
        operation_description=(
            "Authenticate with username and password to obtain an auth token. "
            "No authentication header is required for this endpoint."
        ),
        request_body=LoginSerializer,
        consumes=["application/json"],
        security=[],
        responses={
            200: openapi.Response(
                description="Login successful.",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "success": openapi.Schema(type=openapi.TYPE_BOOLEAN),
                        "message": openapi.Schema(type=openapi.TYPE_STRING),
                        "token": openapi.Schema(
                            type=openapi.TYPE_STRING,
                            description="Use as: Authorization: Token <token>",
                        ),
                        "user": openapi.Schema(type=openapi.TYPE_OBJECT),
                    },
                ),
            )
        },
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        token = _token_for(user)
        return Response(
            {
                "success": True,
                "message": "Login successful.",
                "token": token.key,
                "user": UserSerializer(user).data,
            }
        )


class LogoutView(APIView):
    """Invalidate the current token (or session)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        auth = request.auth
        if isinstance(auth, Token):
            auth.delete()
        else:
            django_logout(request)
        return Response({"success": True, "message": "Logged out successfully."})


class MeView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the authenticated user's profile."""

    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    """Change the authenticated user's password and rotate the auth token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        Token.objects.filter(user=user).delete()
        token = Token.objects.create(user=user)

        return Response(
            {
                "success": True,
                "message": "Password changed successfully.",
                "token": token.key,
            }
        )
