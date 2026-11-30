"""Contratos operacionais: privacidade, contadores e isolamento dos probes."""
from unittest.mock import MagicMock, patch

from django.db import OperationalError
from django.test import RequestFactory, SimpleTestCase
from django.urls import ResolverMatch

from core.observability import LATENCY, REQUESTS, MetricsMiddleware, live, metrics, ready
from django.http import HttpResponse


class ObservabilityTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    def test_normaliza_identificador_e_nao_exporta_query_string(self):
        request = self.factory.get('/api/clientes/928371/?email=sigilo@example.org')
        request.resolver_match = ResolverMatch(
            lambda r: None, (), {}, route='api/clientes/<int:pk>/',
        )
        counter = REQUESTS.labels('GET', 'api/clientes/<int:pk>/', '200')
        before = counter._value.get()
        MetricsMiddleware(lambda r: HttpResponse('ok'))(request)
        self.assertEqual(counter._value.get(), before + 1)
        exported = metrics(self.factory.get('/metrics/')).content.decode()
        self.assertIn('api/clientes/<int:pk>/', exported)
        self.assertNotIn('928371', exported)
        self.assertNotIn('sigilo@example.org', exported)

    def test_rota_inexistente_e_metodo_arbitrario_tem_labels_limitados(self):
        request = self.factory.generic('ARBITRARIO', '/segredo-aleatorio')
        counter = REQUESTS.labels('OTHER', 'unmatched', '404')
        before = counter._value.get()
        MetricsMiddleware(lambda r: HttpResponse(status=404))(request)
        self.assertEqual(counter._value.get(), before + 1)

    def test_resposta_500_e_medida(self):
        request = self.factory.get('/falha')
        counter = REQUESTS.labels('GET', 'unmatched', '500')
        before = counter._value.get()
        response = MetricsMiddleware(lambda r: HttpResponse(status=500))(request)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(counter._value.get(), before + 1)

    def test_scrape_e_probes_nao_inflam_trafego(self):
        with patch.object(REQUESTS, 'labels') as counter, patch.object(LATENCY, 'labels') as latency:
            for path in ('/metrics/', '/api/live/', '/api/health/', '/api/ready/'):
                MetricsMiddleware(lambda r: HttpResponse('ok'))(self.factory.get(path))
            counter.assert_not_called()
            latency.assert_not_called()

    def test_liveness_nao_acessa_banco(self):
        self.assertEqual(live(self.factory.get('/api/live/')).status_code, 200)

    @patch('core.observability.connection')
    def test_readiness_depende_do_banco(self, database):
        database.cursor.side_effect = OperationalError('senha-privada')
        response = ready(self.factory.get('/api/ready/'))
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(b'senha-privada', response.content)

    @patch('core.observability.cache')
    @patch('core.observability.connection')
    def test_readiness_depende_do_redis(self, database, cache):
        database.cursor.return_value.__enter__.return_value = MagicMock()
        cache.set.side_effect = ConnectionError('redis inacessivel')
        self.assertEqual(ready(self.factory.get('/api/ready/')).status_code, 503)

    @patch('core.observability.cache')
    @patch('core.observability.connection')
    def test_readiness_valida_ambas_dependencias(self, database, cache):
        database.cursor.return_value.__enter__.return_value = MagicMock()
        cache.get.return_value = 'ok'
        self.assertEqual(ready(self.factory.get('/api/ready/')).status_code, 200)
        cache.delete.assert_called_once()
