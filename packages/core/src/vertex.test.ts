import type { GoogleGenAI } from '@google/genai';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from './shared/logger.js';
import { createVertexClient } from './vertex.js';

function fakeAi() {
	const generateContent = vi.fn(async (_request: { model: string }) => ({ text: '{}' }));
	const countTokens = vi.fn(async (_request: { model: string }) => ({ totalTokens: 1 }));
	const embedContent = vi.fn(async () => ({ embeddings: [{ values: [1] }] }));
	// mulder-allow-type-assertion: the client only uses these three SDK methods.
	const ai = { models: { generateContent, countTokens, embedContent } } as unknown as GoogleGenAI;
	return { ai, generateContent, countTokens, embedContent };
}

describe('createVertexClient', () => {
	it('sends every generation call to the configured model and embeddings to their own client', async () => {
		const generation = fakeAi();
		const embedding = fakeAi();
		const client = createVertexClient(generation.ai, {
			model: 'configured-model',
			embeddingAi: embedding.ai,
			maxConcurrentRequests: 1,
			requestTimeoutMs: 1000,
			logger: createLogger({ level: 'silent' }),
		});

		await client.generateStructured({ prompt: 'p', schema: {} });
		await client.generateText({ prompt: 'p' });
		await client.groundedGenerate({ prompt: 'p' });
		await client.countTokens('p');
		await client.embed(['p'], 'embedding-model', 1);

		const models = [...generation.generateContent.mock.calls, ...generation.countTokens.mock.calls].map(
			([request]) => request.model,
		);
		expect(models).toEqual(Array(4).fill('configured-model'));
		expect(embedding.embedContent).toHaveBeenCalledOnce();
		expect(generation.embedContent).not.toHaveBeenCalled();
	});
});
