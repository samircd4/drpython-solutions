# Use official Python image
FROM python:3.13-slim

# Prevent Python from writing pyc files
ENV PYTHONDONTWRITEBYTECODE=1

# Prevent Python from buffering stdout/stderr
ENV PYTHONUNBUFFERED=1

# Install system dependencies
RUN apt-get update && apt-get install -y \
    curl \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install uv
RUN curl -LsSf https://astral.sh/uv/install.sh | sh

# Add uv to PATH
ENV PATH="/root/.local/bin:$PATH"
ENV UV_PYTHON_DOWNLOADS=never UV_PYTHON=python3.13

# Set work directory
WORKDIR /app

# Copy dependency files first for better caching
COPY pyproject.toml uv.lock* ./

# Install dependencies
RUN uv sync --frozen --no-dev

# Copy project files
COPY . .

# Expose Django port
EXPOSE 8000

# Run migrations, then start uvicorn. --reload (file watching) only in development
# (DJANGO_DEBUG=True); otherwise UVICORN_WORKERS processes (default 1). More than
# one worker needs Redis for the cache and the channel layer, which DEBUG=False uses.
CMD ["sh", "-c", "uv run python manage.py migrate && case \"$(echo \"${DJANGO_DEBUG-True}\" | tr A-Z a-z)\" in true|1|yes) exec uv run uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --reload ;; *) exec uv run uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --workers ${UVICORN_WORKERS:-1} ;; esac"]
