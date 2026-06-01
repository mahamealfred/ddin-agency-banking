FROM node:21-alpine
WORKDIR /app
COPY shared/ ./shared/
COPY api-gateway/package*.json ./api-gateway/
WORKDIR /app/api-gateway
RUN npm ci --only=production
COPY api-gateway/src/ ./src/
EXPOSE 4000
CMD ["node", "src/server.js"]
