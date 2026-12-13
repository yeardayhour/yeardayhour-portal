FROM node:20-alpine
ENV TZ=Asia/Seoul
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
RUN mkdir -p /app/data/uploads
ENV PORT=80
ENV DROP_DATA_DIR=/app/data
EXPOSE 80
CMD ["npm", "start"]
