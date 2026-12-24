import { describe, expect, it, vi } from 'vitest';

vi.mock('@mulder/core', () => ({
	loadConfig: vi.fn(() => ({
		analysis: { enabled: true, evidence_theses: ['internal thesis'] },
		ontology: { entity_types: [{ name: 'person', description: 'internal prompt text', attributes: [] }] },
		translation: {
			default_target_language: 'de',
			enabled: true,
			supported_languages: ['de', 'fr'],
		},
	})),
}));

describe('runtime config facade', () => {
	it('exposes only safe UI settings', async () => {
		const { getRuntimeConfig } = await import('./runtime-config.js');

		expect(getRuntimeConfig()).toEqual({
			data: {
				analysis_enabled: true,
				entity_types: ['person'],
				translation: {
					default_target_language: 'de',
					enabled: true,
					supported_languages: ['de', 'fr'],
				},
			},
		});
	});
});
