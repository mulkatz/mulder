import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadConfig } from '@mulder/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApiServer } from './index.js';

let directory: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'mulder-api-secrets-'));
	const configPath = join(directory, 'config.yaml');
	writeFileSync(configPath, readFileSync(resolve('mulder.config.example.yaml'), 'utf-8'));
	vi.stubEnv('MULDER_CONFIG', configPath);
	vi.stubEnv('MULDER_API_PORT', '18099');
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(directory, { force: true, recursive: true });
});

describe('API secrets from environment references', () => {
	it('resolves environment references for API keys and the session secret', () => {
		vi.stubEnv('MULDER_API_KEY', 'resolved-key');
		vi.stubEnv('MULDER_SESSION_SECRET', 'resolved-secret');

		const { auth } = loadConfig().api;

		expect(auth.api_keys[0]?.key).toBe('resolved-key');
		expect(auth.browser.session_secret).toBe('resolved-secret');
	});

	it('refuses to start while a reference is unresolved, because the placeholder text is public', () => {
		vi.stubEnv('MULDER_API_KEY', undefined);
		vi.stubEnv('MULDER_SESSION_SECRET', 'resolved-secret');

		expect(() => startApiServer().close()).toThrow(/MULDER_API_KEY/);
	});
});
