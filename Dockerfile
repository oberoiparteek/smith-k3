# Stage 1: Build React frontend
FROM node:20-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Serve using Python FastAPI backend
FROM python:3.11-slim
WORKDIR /code

# Install system dependencies for audio decoding and whisper
RUN apt-get update && apt-get install -y --no-install-recommends \
    libsndfile1 ffmpeg git && \
    rm -rf /var/lib/apt/lists/*

# Create a non-root user (Hugging Face Spaces runs as user ID 1000)
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH

WORKDIR $HOME/app

# Install Python requirements
COPY --chown=user backend/requirements.txt ./
RUN pip install --no-cache-dir --user -r requirements.txt

# Copy backend code
COPY --chown=user backend/app ./backend/app

# Copy built frontend static assets
COPY --chown=user --from=frontend-build /app/frontend/dist ./frontend/dist

# Hugging Face Spaces requires exposing and listening on port 7860
EXPOSE 7860

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "7860"]
