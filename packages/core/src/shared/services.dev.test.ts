import { expect, it } from 'vitest';
import { loadConfig } from '../config/index.js';
import { createLogger } from './logger.js';
import { createDevServices } from './services.dev.js';

function cosine(a: number[], b: number[]): number {
	const dot = a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
	return dot / (Math.hypot(...a) * Math.hypot(...b));
}

it('dev embeddings give comparable vectors, so local vector search ranks shared words first', async () => {
	const { embedding } = createDevServices(loadConfig('mulder.config.example.yaml'), createLogger({ level: 'silent' }));
	const [query, related, unrelated, empty] = (
		await embedding.embed(['Phoenix lights', 'Lights over Phoenix harbor', 'Quarterly budget table', ''])
	).map((result) => result.vector);

	expect(query).toHaveLength(768);
	expect(cosine(query, related)).toBeGreaterThan(cosine(query, unrelated));
	expect(cosine(query, empty)).not.toBeNaN();
});
