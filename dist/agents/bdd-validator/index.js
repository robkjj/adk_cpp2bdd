"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const functions_framework_1 = require("@google-cloud/functions-framework");
const storage_1 = require("@google-cloud/storage");
const ai_clients_1 = require("../../lib/ai-clients");
const path = __importStar(require("path"));
const storage = new storage_1.Storage();
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'my-gcp-project';
const aiClients = new ai_clients_1.AIClients(PROJECT_ID);
(0, functions_framework_1.cloudEvent)('validateBdd', async (event) => {
    const fileData = event.data;
    if (!fileData || !fileData.name || !fileData.bucket) {
        console.error('Invalid storage event data');
        return;
    }
    const fileName = fileData.name;
    const bucketName = fileData.bucket;
    // Only process files in generated_bdd/
    if (!fileName.startsWith('generated_bdd/')) {
        console.log(`Skipping file not in generated_bdd/: ${fileName}`);
        return;
    }
    console.log(`Validating BDD file: ${fileName}`);
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(fileName);
    // Read BDD Content and Metadata
    const [contentBuffer] = await file.download();
    const bddContent = contentBuffer.toString('utf-8');
    const [metadata] = await file.getMetadata();
    const customMetadata = metadata.metadata || {};
    const sourceCppName = customMetadata['source_cpp'];
    const retryCount = parseInt(customMetadata['retry_count'] || '0', 10);
    const originalName = customMetadata['original_name'] || 'unknown_source.cpp';
    let sourceCppContent = "";
    if (sourceCppName) {
        const cppFile = bucket.file(sourceCppName);
        try {
            const [cppBuffer] = await cppFile.download();
            sourceCppContent = cppBuffer.toString('utf-8');
        }
        catch (e) {
            console.warn(`Could not read source C++ file: ${sourceCppName}`);
        }
    }
    // Calls Claude API for Validation
    const prompt = `Validate the following BDD Feature file against the provided C++ source code.
  Check for:
  1. Missing Input/Output definitions.
  2. Data type mismatches.
  3. Coverage of business rules in C++.
  4. Feasibility for a Java Spring Boot implementation.
  
  If valid, start response with "VALID".
  If invalid, start response with "INVALID" followed by a concise list of issues.
  Then provide a "SPRING BOOT RECOMMENDATION" section.
  `;
    const context = `Source C++:\n${sourceCppContent}\n\nGenerated BDD:\n${bddContent}`;
    const aiResponse = await aiClients.generateClaudeResponse(prompt, context);
    const isValid = aiResponse.trim().toUpperCase().startsWith("VALID");
    if (isValid) {
        console.log("BDD Validated successfully.");
        // Move to validated_bdd/
        const validatedName = fileName.replace('generated_bdd/', 'validated_bdd/');
        const validatedFile = bucket.file(validatedName);
        await file.copy(validatedFile);
        // Save Report
        const reportName = validatedName.replace('.feature', '_report.md');
        await bucket.file(reportName).save(aiResponse);
        console.log(`Moved to ${validatedName} and saved report.`);
    }
    else {
        console.log(`BDD Validation Failed (Retry ${retryCount}).`);
        if (retryCount < 2) {
            // FEEDBACK LOOP: Trigger C++ Agent again
            // We do this by updating the SOURCE C++ file (or rewriting it) to trigger the 'finalize' event on that function
            // Note: To avoid infinite loops on the *same* file hash if GCS dedupes, we might need to change content or metadata.
            // Updating metadata only fires metadata update, which might not trigger the simple function if it listens to finalize. 
            // Safest is to overwrite the file with same content but new metadata.
            if (sourceCppName) {
                const cppFile = bucket.file(sourceCppName);
                const feedback = aiResponse; // Use the full response as feedback or extract issues
                const newMetadata = {
                    contentType: 'text/plain', // preserve type
                    metadata: {
                        feedback: feedback,
                        retry_count: (retryCount + 1).toString(),
                        original_name: originalName
                    }
                };
                // To ensure 'finalize' trigger, we must upload/rewrite. copying to itself works.
                await cppFile.copy(cppFile, {
                    metadata: newMetadata.metadata
                });
                console.log(`Triggered retry for ${sourceCppName} with feedback.`);
            }
        }
        else {
            // ERROR STATE: 2nd failure
            console.log("Max retries reached. Logging to bdd_error/.");
            const baseName = path.basename(fileName);
            const errorFileName = `bdd_error/${baseName}_error_report.md`;
            const errorReport = `# BDD Validation Failure Report
          File: ${originalName}
          Retries: ${retryCount}
          
          ## AI Validation Output
          ${aiResponse}
          `;
            await bucket.file(errorFileName).save(errorReport);
        }
    }
});
