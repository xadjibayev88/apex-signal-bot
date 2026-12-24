# 1) Voila uslubidagi ilova (React SPA) — app/spa ga yig'iladi
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npx tsc -b && npx vite build --outDir /spa --emptyOutDir

# 2) Server (FastAPI): signal mexanizmi, to'lovlar, Telegram bot, API
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 APEX_SPA=1 TRADING_MODE=demo
WORKDIR /app
# rasmli signallarni o'qish uchun (juftlik nomi va narx skrinshotdan) — bepul, mahalliy OCR
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
# bot xabarlari tarjimasi (app/botlang.py) ilova lug'atidan o'qiladi
COPY web/src/i18n/locales/en.json web/src/i18n/locales/ru.json ./app/locales/
COPY --from=web /spa ./app/spa
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
