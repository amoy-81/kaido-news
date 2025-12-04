# 1. Use official Node image
FROM node:20-slim

# 2. Set working directory
WORKDIR /usr/src/app

# 3. Copy package files and install deps
COPY package*.json ./
RUN npm install

# 4. Copy rest of the project
COPY . .

# 5. Build NestJS app
RUN npm run build

# 6. Start command
CMD ["node", "dist/main"]
