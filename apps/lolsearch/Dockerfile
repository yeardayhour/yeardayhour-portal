FROM node:22-alpine

WORKDIR /app

COPY backend/package*.json ./
RUN npm install --omit=dev

COPY backend/server.js ./server.js
COPY frontend/ ./public

ENV PORT=80
EXPOSE 80

CMD ["node", "server.js"]
