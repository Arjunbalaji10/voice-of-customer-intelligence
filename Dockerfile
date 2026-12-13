FROM node:24-bookworm-slim AS node-runtime
FROM python:3.14-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
WORKDIR /app
COPY voice-of-customer-intelligence/frontend/package*.json /app/voice-of-customer-intelligence/frontend/
RUN cd /app/voice-of-customer-intelligence/frontend && npm ci --include=dev --no-audit --no-fund
COPY voice-of-customer-intelligence/frontend/ /app/voice-of-customer-intelligence/frontend/
COPY voice-of-customer-intelligence/engine/ /app/voice-of-customer-intelligence/engine/
COPY voice-of-customer-intelligence/fixtures/ /app/voice-of-customer-intelligence/fixtures/
COPY voice-of-customer-intelligence/artifacts/evaluation/ /app/voice-of-customer-intelligence/artifacts/evaluation/
COPY UrbanCompany-Feedback-Collector/scripts/ /app/UrbanCompany-Feedback-Collector/scripts/
COPY UrbanCompany-Feedback-Collector/config/ /app/UrbanCompany-Feedback-Collector/config/
COPY static-demo/data/ /app/static-demo/data/
COPY static-demo/authorization/ /app/static-demo/authorization/
ENV NODE_ENV=production VOC_HOSTED_APP=true VOC_PYTHON_PATH=/usr/local/bin/python3 PYTHONDONTWRITEBYTECODE=1 VOC_GROQ_EXTERNAL_ENABLED=false TMPDIR=/tmp/voc-work
RUN cd /app/voice-of-customer-intelligence/frontend && npm run build && groupadd --gid 10001 voc && useradd --uid 10001 --gid 10001 --no-create-home voc && mkdir -p /tmp/voc-work && chown 10001:10001 /tmp/voc-work && chmod 700 /tmp/voc-work
WORKDIR /app/voice-of-customer-intelligence/frontend
USER 10001:10001
EXPOSE 10000
CMD ["node", "scripts/hosted-server.mjs"]
