#!/usr/bin/env bash
set -e

COMPOSE_FILE="docker-compose.agent.yml"
SERVICE="gemini-sandbox"

# Prevent accidentally running this from inside the container
if [ -f /.dockerenv ]; then
  echo "Already inside the isolated container. Just run: gemini"
  exit 1
fi

# Start the sandbox container in the background if it isn't running
docker compose -f "$COMPOSE_FILE" up -d

# Wait cleanly if this is a fresh container installing gemini-cli
until docker compose -f "$COMPOSE_FILE" exec -T "$SERVICE" bash -c 'export PATH="/home/node/.npm-global/bin:$PATH"; command -v gemini >/dev/null 2>&1'; do
  echo "Waiting for Gemini CLI to finish initializing..."
  sleep 2
done

# Attach directly to Gemini CLI
exec docker compose -f "$COMPOSE_FILE" exec "$SERVICE" gemini "$@"