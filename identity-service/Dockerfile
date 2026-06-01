FROM node:21-alpine
WORKDIR /app
COPY shared/ ./shared/
COPY identity-service/package*.json ./identity-service/
WORKDIR /app/identity-service
RUN npm ci --only=production
COPY identity-service/src/ ./src/
EXPOSE 4004
CMD ["node", "src/server.js"]
