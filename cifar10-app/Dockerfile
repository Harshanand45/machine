FROM python:3.11-slim

WORKDIR /app

# Install dependencies first (layer caching)
# Note: Koyeb builds from the repo root, so we add the cifar10-app/ prefix
COPY cifar10-app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy app files
COPY cifar10-app/app.py .
COPY cifar10-app/cifar10_cnn_model.pkl .
COPY cifar10-app/static/ ./static/

# Koyeb injects $PORT at runtime
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
