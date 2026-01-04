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
// Initialize AI setup (Project ID would ideally come from env var)
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'my-gcp-project';
const aiClients = new ai_clients_1.AIClients(PROJECT_ID);
(0, functions_framework_1.cloudEvent)('processCppToBdd', async (event) => {
    const fileData = event.data;
    if (!fileData || !fileData.name || !fileData.bucket) {
        console.error('Invalid storage event data');
        return;
    }
    const fileName = fileData.name;
    const bucketName = fileData.bucket;
    // Filter: Only process .cpp or .h files, or files specifically marked for retry
    if (!fileName.endsWith('.cpp') && !fileName.endsWith('.h') && !fileName.endsWith('.cc')) {
        console.log(`Skipping non-C++ file: ${fileName}`);
        return;
    }
    console.log(`Processing file: ${fileName} from bucket: ${bucketName}`);
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(fileName);
    // Read File Content
    const [contentBuffer] = await file.download();
    const content = contentBuffer.toString('utf-8');
    // Check Metadata for Feedback loop
    const [metadata] = await file.getMetadata();
    const customMetadata = metadata.metadata || {};
    const feedback = customMetadata['feedback'];
    const retryCount = parseInt(customMetadata['retry_count'] || '0', 10);
    console.log(`Retry Count: ${retryCount}`);
    if (feedback) {
        console.log(`Received feedback: ${feedback}`);
    }
    // Generate BDD
    let prompt = `Analyze the following C++ code and generate a Gherkin BDD feature file (.feature).
  Focus on the business requirements and scenarios implied by the code logic.`;
    if (feedback) {
        prompt += `\n\nIMPORTANT: The previous generation had issues. 
      Please fix them based on this feedback: "${feedback}".
      ensure the format is valid Gherkin.`;
    }
    try {
        const bddContent = await aiClients.generateGeminiResponse(prompt, content);
        // Save to 'generated_bdd/'
        // If it's a retry, keep the original base name if possible or use current name
        const originalName = customMetadata['original_name'] || fileName;
        const baseName = path.basename(originalName, path.extname(originalName));
        const bddFileName = `generated_bdd/${baseName}_v${retryCount}.feature`;
        const bddFile = bucket.file(bddFileName);
        // Pass forward metadata
        const newMetadata = {
            contentType: 'text/plain',
            metadata: {
                source_cpp: fileName,
                retry_count: retryCount.toString(),
                original_name: originalName
            }
        };
        await bddFile.save(bddContent, newMetadata);
        console.log(`Generated BDD saved to: gs://${bucketName}/${bddFileName}`);
    }
    catch (error) {
        console.error('Error generating BDD:', error);
        // In a real system, might want to write to an error directory
    }
});
