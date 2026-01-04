#!/bin/bash
# Deployment script for GCP ADK Agents
# Prerequisites: gcloud CLI installed and authenticated, Project ID set

PROJECT_ID=$(gcloud config get-value project)
REGION="us-central1"
BUCKET_NAME="${PROJECT_ID}-adk-source"

echo "Deploying to Project: $PROJECT_ID in Region: $REGION"

# 1. Create Bucket if not exists
echo "Creating Storage Bucket: gs://$BUCKET_NAME"
gcloud storage buckets create gs://$BUCKET_NAME --location=$REGION || echo "Bucket might already exist"

# 2. Deploy C++ to BDD Agent
echo "Deploying C++ to BDD Agent..."
gcloud functions deploy cpp-to-bdd-agent \
    --gen2 \
    --runtime=nodejs20 \
    --region=$REGION \
    --source=. \
    --entry-point=processCppToBdd \
    --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
    --trigger-event-filters="bucket=$BUCKET_NAME" \
    --set-env-vars=GCP_PROJECT_ID=$PROJECT_ID

# 3. Deploy BDD Validator Agent
echo "Deploying BDD Validator Agent..."
gcloud functions deploy bdd-validator-agent \
    --gen2 \
    --runtime=nodejs20 \
    --region=$REGION \
    --source=. \
    --entry-point=validateBdd \
    --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
    --trigger-event-filters="bucket=$BUCKET_NAME" \
    --set-env-vars=GCP_PROJECT_ID=$PROJECT_ID

echo "Deployment Complete!"
echo "To trigger the flow, upload a .cpp file to gs://$BUCKET_NAME"
