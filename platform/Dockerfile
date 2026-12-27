# 1) Voila uslubidagi ilova (React SPA) — app/spa ga yig'iladi
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npx tsc -b && npx vite build --outDir /spa --emptyOutDir

# O'zbekcha ovoz (app/uzvoice.py): model va uni ishga tushiradigan kutubxona. Alohida bosqich — kod o'zgarsa qayta yuklanmaydi.
FROM node:22-slim AS ovoz
WORKDIR /v
COPY uz-voice/package.json uz-voice/package-lock.json uz-voice/fetch.mjs ./
RUN npm ci --ignore-scripts && find node_modules/onnxruntime-node/bin -mindepth 2 -maxdepth 3 -type d ! -name linux ! -path '*linux/x64*' -prune -exec rm -rf {} +
RUN node fetch.mjs /v/model

# 2) Server (FastAPI): signal mexanizmi, to'lovlar, Telegram bot, API
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 APEX_SPA=1 TRADING_MODE=demo
WORKDIR /app
# rasmli signallarni o'qish uchun (juftlik nomi va narx skrinshotdan) — bepul, mahalliy OCR
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY uz-voice ./uz-voice
COPY --from=ovoz /usr/local/bin/node /usr/local/bin/node
COPY --from=ovoz /v/node_modules ./uz-voice/node_modules
COPY --from=ovoz /v/model ./uz-voice/model
# bot xabarlari tarjimasi (app/botlang.py) ilova lug'atidan o'qiladi
COPY web/src/i18n/locales/en.json web/src/i18n/locales/ru.json ./app/locales/
COPY --from=web /spa ./app/spa
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
