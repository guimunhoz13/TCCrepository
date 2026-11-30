from django.conf import settings
from django.contrib import admin
from django.db import connection, OperationalError
from django.http import JsonResponse
from django.urls import path, include
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny

from advocacia.views import LoginSegundoFatorView, LoginView, LogoutView, RenovarTokenView
from advocacia.views.fotos import FotoProtegidaView
from core.observability import live, ready, metrics


def health(request):
    """Verifica se a API e o banco conseguem atender requisições."""
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
    except OperationalError:
        return JsonResponse({'status': 'indisponivel', 'service': 'LexNexo'}, status=503)
    return JsonResponse({'status': 'ok', 'service': 'LexNexo'})


urlpatterns = [

    path('metrics/', metrics, name='metrics'),
    path('api/live/', live, name='live'),
    path('api/ready/', ready, name='ready'),

    path('api/health/', health, name='health'),

    path(
        "admin/",
        admin.site.urls
    ),

    path(
        "api/login/",
        LoginView.as_view(),
        name="login"
    ),

    path(
        "api/login/2fa/",
        LoginSegundoFatorView.as_view(),
        name="login-2fa"
    ),

    path(
        "api/token/refresh/",
        RenovarTokenView.as_view(),
        name="token_refresh"
    ),

    path(
        "api/logout/",
        LogoutView.as_view(),
        name="logout"
    ),

    path("api/fotos/<path:arquivo>", FotoProtegidaView.as_view(), name="foto-protegida"),

    path(
        "api/",
        include("advocacia.urls")
    ),

]

if settings.API_DOCS_PUBLICAS:
    documentacao = {"permission_classes": [AllowAny], "authentication_classes": []}
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(**documentacao), name="schema"),
        path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema", **documentacao), name="swagger"),
        path("api/redoc/", SpectacularRedocView.as_view(url_name="schema", **documentacao), name="redoc"),
    ]
