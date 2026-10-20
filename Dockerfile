# Reproducible headless render box: Playwright Chromium + FFmpeg.
FROM mcr.microsoft.com/playwright:v1.49.1-jammy

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

# The capture loads arbitrary third-party sites: never run that as root.
# (pwuser ships with the Playwright image; compose maps it to your host UID.)
RUN chown -R pwuser:pwuser /app
USER pwuser

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PLAYWRIGHT_NO_SANDBOX=1 \
    HOME=/tmp

CMD ["node", "cli.js"]
