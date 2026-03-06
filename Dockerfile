# Run the Slack bot in a container. Use with any host (VPS, Railway, Fly.io, etc.).

FROM node:20-alpine

WORKDIR /app

# Install dependencies first (better layer caching)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# Copy app and ensure data directory exists
COPY src ./src
RUN mkdir -p data

ENV NODE_ENV=production
CMD ["npm", "start"]
