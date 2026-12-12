FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source code and static assets
COPY database.py models.py main.py ./
COPY static ./static

# Prepare data directory
RUN mkdir -p /app/data

ENV DB_PATH=/app/data/couple.db
ENV PORT=8010

EXPOSE 8010

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8010"]
