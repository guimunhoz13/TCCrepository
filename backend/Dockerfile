# syntax=docker/dockerfile:1
FROM python:3.12-slim AS dependencies
ENV PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip wheel --wheel-dir=/wheels -r requirements.txt

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    LEXNEXO_ENV_FILE=/dev/null
WORKDIR /app
COPY --from=dependencies /wheels /wheels
RUN pip install --no-cache-dir /wheels/* && rm -rf /wheels \
    && groupadd --gid 10001 lexnexo \
    && useradd --uid 10001 --gid lexnexo --no-create-home lexnexo
COPY --chown=lexnexo:lexnexo . .
# collectstatic não acessa o banco; a chave existe apenas nesta etapa de build.
RUN SECRET_KEY=chave-temporaria-somente-build python manage.py collectstatic --noinput \
    && mkdir -p /app/media && chown -R lexnexo:lexnexo /app/media
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/ready/', timeout=3)"
# Um worker mantém os contadores Prometheus consistentes; concorrência em threads.
CMD ["gunicorn", "core.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "1", "--threads", "4", "--timeout", "120", "--access-logfile", "-", "--error-logfile", "-"]
