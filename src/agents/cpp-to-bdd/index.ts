import { cloudEvent, CloudEvent } from '@google-cloud/functions-framework';
import { Storage } from '@google-cloud/storage';
import { AIClients } from '../../lib/ai-clients';
import * as path from 'path';

const storage = new Storage();
// Initialize AI setup (Project ID would ideally come from env var)
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'my-gcp-project';
const aiClients = new AIClients(PROJECT_ID);

interface StorageEventData {
    bucket: string;
    name: string;
    metadata?: {
        feedback?: string;
        retry_count?: string;
        original_name?: string;
    };
}

cloudEvent('processCppToBdd', async (event: CloudEvent<StorageEventData>) => {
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
    const customMetadata = (metadata as any).metadata || {};

    const feedback = customMetadata['feedback'] as string | undefined;
    const retryCount = parseInt((customMetadata['retry_count'] as string) || '0', 10);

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

    } catch (error) {
        console.error('Error generating BDD:', error);
        // In a real system, might want to write to an error directory
    }
});
