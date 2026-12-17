import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { getEnvConfig } from '../config/env.js';

/**
 * Instantiates a LangChain Gemini chat model using environment configuration.
 */
export function createGeminiModel(options = {}) {
  const env = getEnvConfig();
  const apiKey = options.apiKey ?? env.geminiApiKey;
  const model = options.model ?? env.geminiModel;

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured for the LLM provider.');
  }

  return new ChatGoogleGenerativeAI({
    model,
    apiKey,
    temperature: options.temperature ?? 0.3,
  });
}
