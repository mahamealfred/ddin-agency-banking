FROM node:21-alpine
WORKDIR /app
COPY shared/ ./shared/
COPY agency-service/package*.json ./agency-service/
WORKDIR /app/agency-service
RUN npm ci --only=production
COPY agency-service/src/ ./src/
EXPOSE 4001
CMD ["node", "src/server.js"]
