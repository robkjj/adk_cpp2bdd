# GCP ADK Agents Project

This project implements a Google Cloud Platform (GCP) Application Development Kit (ADK) using TypeScript. It features two autonomous AI agents designed to streamline the conversion of C++ code into Behavior-Driven Development (BDD) specifications and validate them for Java Spring Boot migration.

## Architecture

The system consists of two event-driven Cloud Functions that interact via Google Cloud Storage:

1.  **C++ to BDD Agent** (`src/agents/cpp-to-bdd`)
    *   **Trigger**: Upload of a C++ file (`.cpp`, `.h`, `.cc`) to the source bucket.
    *   **AI Model**: Gemini 3 Pro (via Vertex AI).
    *   **Function**: Analyzes the legacy C++ code and creates a Gherkin feature file.
    *   **Output**: Saves the generated file to the `generated_bdd/` folder in the same bucket.
    *   **Feedback Loop**: Accepts feedback metadata to retry generation if validation fails.

2.  **BDD Validation Agent** (`src/agents/bdd-validator`)
    *   **Trigger**: Creation of a file in the `generated_bdd/` folder.
    *   **AI Model**: Claude Sonnet 4.5.
    *   **Function**: Validates the generated BDD against the original C++ code. Checks for:
        *   Missing inputs/outputs.
        *   Data type mismatches.
        *   Spring Boot feasibility.
    *   **Output logic**:
        *   **Valid**: Moves file to `validated_bdd/` and generates a migration report.
        *   **Invalid (1st time)**: Triggers the C++ Agent again with specific feedback.
        *   **Invalid (2nd time)**: Logs a final error report to `bdd_error/`.

## Project Structure

```text
gcp_adk/
├── src/
│   ├── agents/
│   │   ├── cpp-to-bdd/     # Logic for the Gemini-powered analysis agent
│   │   └── bdd-validator/  # Logic for the Claude-powered validation agent
│   └── lib/
│       └── ai-clients.ts   # Shared wrapper for Vertex AI and Model interactions
├── deploy.sh               # Shell script to deploy functions to GCP
├── package.json            # Node.js dependencies
├── tsconfig.json           # TypeScript configuration
└── README.md               # This file
```

## How to Run

### Prerequisites
*   Node.js (v20+)
*   Google Cloud SDK (`gcloud`) installed and authenticated
*   A GCP Project with Cloud Functions, Cloud Storage, and Vertex AI APIs enabled.

### 1. Installation
Install the project dependencies:
```bash
npm install
```

### 2. Build
Compile the TypeScript code to JavaScript:
```bash
npm run build
# OR
npx tsc
```

### 3. Deploy
Use the provided script to deploy the functions to Google Cloud. Make sure your `gcloud` project is set correctly.
```bash
./deploy.sh
```
*Note: The script creates a storage bucket named `<project-id>-adk-source` if it doesn't exist.*

### 4. Usage
Upload a C++ file to the bucket to start the process:
```bash
gcloud storage cp path/to/legacy_code.cpp gs://<your-project-id>-adk-source
```

Check the logs to see the agents in action:
```bash
gcloud functions logs read cpp-to-bdd-agent
gcloud functions logs read bdd-validator-agent
```
