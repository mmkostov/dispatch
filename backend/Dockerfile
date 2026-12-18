FROM oven/bun:1 AS frontend-build

WORKDIR /app

COPY package.json bun.lock* /app/
COPY frontend/package.json /app/frontend/

WORKDIR /app/frontend

RUN bun install

COPY ./frontend /app/frontend

ARG VITE_API_URL=

RUN bun run build


FROM python:3.15-slim

ENV PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends curl libpq5 && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.9.26 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1
ENV UV_LINK_MODE=copy

WORKDIR /app/

ENV PATH="/app/.venv/bin:$PATH"

COPY pyproject.toml uv.lock /app/
COPY backend/pyproject.toml /app/backend/

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --no-install-workspace --package app

COPY ./backend/scripts /app/backend/scripts
COPY ./backend/alembic.ini /app/backend/
COPY ./backend/app /app/backend/app
COPY ./ml /app/ml
COPY --from=frontend-build /app/backend/app/frontend /app/backend/app/frontend

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --package app

WORKDIR /app/backend/

CMD ["fastapi", "run", "app/main.py", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
