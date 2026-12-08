FROM node:22-alpine AS frontend
RUN apk add --no-cache python3
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt /app/server/requirements.txt
RUN pip install --no-cache-dir -r /app/server/requirements.txt
COPY server /app/server
COPY --from=frontend /app/dist /app/dist
ENV UNDERCITY_DB=/app/data/undercity.sqlite3
EXPOSE 8000
CMD ["python", "server/railway_boot.py"]
