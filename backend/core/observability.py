"""Métricas técnicas: nunca exporta usuários, documentos, IDs ou query strings.

Execute com um worker Gunicorn e várias threads (Dockerfile). Para aumentar a
capacidade, replique pods e configure armazenamento de mídia compartilhado.
"""
from time import perf_counter
from uuid import uuid4

from django.core.cache import cache
from django.db import connection
from django.http import HttpResponse, JsonResponse
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

REQUESTS = Counter(
    'lexnexo_http_requests_total', 'Respostas HTTP por rota normalizada.',
    ['method', 'route', 'status'],
)
LATENCY = Histogram(
    'lexnexo_http_request_duration_seconds', 'Tempo de resposta HTTP.',
    ['method', 'route'],
    buckets=(.005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10),
)
_TECHNICAL_PATHS = {'/metrics/', '/api/health/', '/api/live/', '/api/ready/'}
_METHODS = {'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'}


class MetricsMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path in _TECHNICAL_PATHS:
            return self.get_response(request)
        start = perf_counter()
        status = 500
        try:
            response = self.get_response(request)
            status = response.status_code
            return response
        finally:
            match = getattr(request, 'resolver_match', None)
            route = match.route if match else 'unmatched'
            method = request.method if request.method in _METHODS else 'OTHER'
            REQUESTS.labels(method, route, str(status)).inc()
            LATENCY.labels(method, route).observe(perf_counter() - start)


def metrics(request):
    return HttpResponse(generate_latest(), content_type=CONTENT_TYPE_LATEST)


def live(request):
    """Liveness não consulta dependências: evita reinícios em cascata."""
    return JsonResponse({'status': 'ok', 'service': 'LexNexo'})


def ready(request):
    """Readiness verifica PostgreSQL e cache sem expor detalhes da falha."""
    key = f'health:{uuid4().hex}'
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
        cache.set(key, 'ok', timeout=10)
        available = cache.get(key) == 'ok'
        cache.delete(key)
        if not available:
            raise ConnectionError('cache indisponível')
    except Exception:
        return JsonResponse({'status': 'indisponivel', 'service': 'LexNexo'}, status=503)
    return live(request)
