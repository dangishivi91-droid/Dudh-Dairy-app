FROM node:22-alpine AS frontend-build

WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ backend/
COPY --from=frontend-build /build/frontend/dist frontend/dist

WORKDIR /app/backend
RUN python manage.py collectstatic --no-input

CMD ["sh", "-c", "python manage.py migrate && python manage.py seed_dairy && exec gunicorn backend.wsgi:application --bind 0.0.0.0:${PORT:-10000}"]
