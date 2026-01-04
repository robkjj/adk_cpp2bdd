"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AIClients = exports.CLAUDE_MODEL_NAME = exports.GEMINI_MODEL_NAME = void 0;
const vertexai_1 = require("@google-cloud/vertexai");
// import { Anthropic } from '@anthropic-ai/sdk'; // Removed to avoid dependency error as we use placeholder
// Note: For Claude on Vertex, we typically use the Vertex AI definitions or a specific client. 
// Since specific "Claude Sonnet 4.5" via Vertex might require specific setup, we'll use a generic wrapper approach 
// assuming we might use the Anthropic JS SDK or Vertex Model Garden endpoint.
// For this demo, I will implement a placeholder for Claude that simulates the structure or uses a standard HTTP call to a Vertex Endpoint if needed.
// However, to keep it simple and runnable if keys were present (they aren't), I'll structure it clearly.
// CONSTANTS for Models - UPDATE THESE WHEN NEW MODELS RELEASE
exports.GEMINI_MODEL_NAME = "gemini-1.5-pro-preview-0409"; // Placeholder for 'Gemini 3 Pro'
exports.CLAUDE_MODEL_NAME = "claude-3-5-sonnet@20240620"; // Placeholder for 'Claude Sonnet 4.5' on Vertex
class AIClients {
    vertexAI;
    geminiModel;
    // private claudeClient: any; // Placeholder
    constructor(projectId, location = 'us-central1') {
        this.vertexAI = new vertexai_1.VertexAI({ project: projectId, location });
        this.geminiModel = this.vertexAI.getGenerativeModel({ model: exports.GEMINI_MODEL_NAME });
    }
    async generateGeminiResponse(prompt, fileContent) {
        // Construct the request
        const request = {
            contents: [{
                    role: 'user',
                    parts: [
                        { text: prompt },
                        { text: `\n\nCode Content:\n${fileContent}` }
                    ]
                }]
        };
        const result = await this.geminiModel.generateContent(request);
        const response = await result.response;
        return response.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }
    // Placeholder for Claude on Vertex or Anthropic API
    // In a real scenario, this would likely use `fetch` to call the Vertex AI Prediction Service for the specific endpoint
    async generateClaudeResponse(prompt, contextContent) {
        console.log(`[MOCK] Calling Claude (${exports.CLAUDE_MODEL_NAME}) with prompt length: ${prompt.length}`);
        // Mock response for now, or implement actual HTTP call if endpoints were provided.
        // Returning a dummy valid response structure for testing flow.
        return `[CLAUDE RESPONSE] Analysis complete. 
        SPRING BOOT RECOMMENDATION:
        - Use Spring Boot 3.2
        - Dependencies: Web, Data JPA, Postgres Driver
        
        VALIDATION: Passed.
        `;
    }
}
exports.AIClients = AIClients;
