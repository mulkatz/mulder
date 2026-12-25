/**
 * Config loader — reads mulder.config.yaml, validates, applies defaults, freezes.
 * Every CLI command and pipeline step calls loadConfig() as its first action.
 */

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { ZodError } from 'zod';
import { ConfigValidationError } from './errors.js';
import { mulderConfigSchema } from './schema.js';
import type { MulderConfig } from './types.js';

const DEFAULT_CONFIG_FILENAME = 'mulder.config.yaml';
const EXAMPLE_CONFIG_FILENAME = 'mulder.config.example.yaml';

/**
 * Recursively freezes an object and all nested objects/arrays.
 * Prevents accidental mutation of shared config state.
 */
function deepFreeze<T extends object>(obj: T): Readonly<T> {
	Object.freeze(obj);

	for (const value of Object.values(obj)) {
		if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
			deepFreeze(value);
		}
	}

	return obj;
}

/**
 * Formats a Zod issue path to a dot-separated string.
 * Array indices are rendered as [n].
 */
function formatZodPath(path: readonly PropertyKey[]): string {
	return path
		.map((segment, i) => {
			if (typeof segment === 'number') {
				return `[${segment}]`;
			}
			return i === 0 ? String(segment) : `.${String(segment)}`;
		})
		.join('');
}

const ENV_REFERENCE_PATTERN = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/;

/** Returns the variable name when the value is an environment reference such as `${MULDER_API_KEY}`. */
export function parseEnvReference(value: string): string | undefined {
	return ENV_REFERENCE_PATTERN.exec(value)?.[1];
}

/** Unset variables keep their reference, so commands that do not need the secret still load the config. */
function resolveEnvReference(value: string): string {
	const name = parseEnvReference(value);
	return (name && process.env[name]) || value;
}

function resolveEnvReferences(config: MulderConfig): MulderConfig {
	const { auth } = config.api;
	const { gcp } = config;
	return {
		...config,
		gcp: gcp && {
			...gcp,
			document_ai: { ...gcp.document_ai, processor_id: resolveEnvReference(gcp.document_ai.processor_id) },
		},
		api: {
			...config.api,
			auth: {
				...auth,
				api_keys: auth.api_keys.map((entry) => ({ ...entry, key: resolveEnvReference(entry.key) })),
				browser: { ...auth.browser, session_secret: resolveEnvReference(auth.browser.session_secret) },
			},
		},
	};
}

/**
 * Load, parse, validate, and freeze the Mulder config.
 *
 * Path resolution order:
 * 1. Explicit `path` argument
 * 2. `MULDER_CONFIG` environment variable
 * 3. `./mulder.config.yaml` (CWD), falling back to `./mulder.config.example.yaml`
 *    when the local config is absent in a fresh checkout
 *
 * @throws {ConfigValidationError} on file not found, invalid YAML, or validation failure
 */
export function loadConfig(path?: string): Readonly<MulderConfig> {
	// 1. Resolve path
	const configPath = resolveConfigPath(path);

	// 2. Read file
	let rawContent: string;
	try {
		rawContent = readFileSync(configPath, 'utf-8');
	} catch (err: unknown) {
		const message = err instanceof Error ? err.message : String(err);
		throw new ConfigValidationError([
			{
				path: configPath,
				message: `Cannot read config file: ${message}`,
				code: 'file_not_found',
			},
		]);
	}

	// 3. Parse YAML
	let parsed: unknown;
	try {
		parsed = parseYaml(rawContent);
	} catch (err: unknown) {
		const message = err instanceof Error ? err.message : String(err);
		throw new ConfigValidationError([
			{
				path: configPath,
				message: `Invalid YAML: ${message}`,
				code: 'invalid_yaml',
			},
		]);
	}

	// 4. Validate against Zod schema (applies defaults via .default())
	let config: MulderConfig;
	try {
		config = mulderConfigSchema.parse(parsed);
	} catch (err: unknown) {
		if (err instanceof ZodError) {
			throw new ConfigValidationError(
				err.issues.map((issue) => ({
					path: formatZodPath(issue.path),
					message: issue.message,
					code:
						issue.code === 'custom' && issue.params && typeof issue.params.customCode === 'string'
							? issue.params.customCode
							: issue.code,
				})),
			);
		}
		throw err;
	}

	// 5. Resolve environment references and deep freeze the result
	return deepFreeze(resolveEnvReferences(config));
}

function resolveConfigPath(path?: string): string {
	if (path !== undefined) {
		const configPath = resolve(path);
		return basename(configPath) === DEFAULT_CONFIG_FILENAME ? resolveDefaultConfigPath(configPath) : configPath;
	}
	if (process.env.MULDER_CONFIG !== undefined) {
		const configPath = resolve(process.env.MULDER_CONFIG);
		return basename(configPath) === DEFAULT_CONFIG_FILENAME ? resolveDefaultConfigPath(configPath) : configPath;
	}

	return resolveDefaultConfigPath(resolve(DEFAULT_CONFIG_FILENAME));
}

function resolveDefaultConfigPath(defaultPath: string): string {
	if (existsSync(defaultPath)) {
		return defaultPath;
	}

	const examplePath = resolve(dirname(defaultPath), EXAMPLE_CONFIG_FILENAME);
	return existsSync(examplePath) ? examplePath : defaultPath;
}
