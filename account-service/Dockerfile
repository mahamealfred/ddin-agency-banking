FROM node:21-alpine
WORKDIR /app
COPY shared/ ./shared/
COPY account-service/package*.json ./account-service/
WORKDIR /app/account-service
RUN npm ci --only=production
COPY account-service/src/ ./src/
EXPOSE 4002
CMD ["node", "src/server.js"]
