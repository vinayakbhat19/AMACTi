FROM node:20-slim AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    ENABLE_PLAYWRIGHT=false \
    PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED=false

WORKDIR /app
RUN addgroup --system amacti && adduser --system --ingroup amacti amacti

COPY backend/requirements.lock /app/backend/requirements.lock
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/backend/requirements.lock && \
    pip check

COPY backend/ /app/backend/
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

RUN mkdir -p /app/backend/data/screenshots && chown -R amacti:amacti /app
USER amacti

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/live', timeout=3)" || exit 1

CMD ["sh", "-c", "python -m backend.app.migrations && uvicorn backend.app.main:app --host 0.0.0.0 --port 8000"]
