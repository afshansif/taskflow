#!/usr/bin/env bash
# Point the Azure web app at a specific image. Requires an authenticated Azure CLI.
# Usage: deploy.sh <image:tag>
# Needs AZURE_RESOURCE_GROUP and AZURE_WEBAPP_NAME.
set -euo pipefail

image="${1:?usage: deploy.sh <image:tag>}"
: "${AZURE_RESOURCE_GROUP:?}" "${AZURE_WEBAPP_NAME:?}"

echo "Deploying ${image} to ${AZURE_WEBAPP_NAME}"
az webapp config container set \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --name "$AZURE_WEBAPP_NAME" \
  --container-image-name "docker.io/${image}" \
  --output none

# A restart makes App Service pull the image even when the tag was already configured.
az webapp restart --resource-group "$AZURE_RESOURCE_GROUP" --name "$AZURE_WEBAPP_NAME"
