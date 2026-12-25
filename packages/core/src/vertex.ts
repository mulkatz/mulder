/**
 * Vertex AI wrapper — concurrency-limited, cache-aware wrapper for all
 * Vertex AI calls (Gemini structured output, text generation, grounded
 * generation, and embeddings).
 *
 * All pipeline steps call these functions via the service interfaces,
 * never the Vertex AI SDK directly.
 *
 * **Concurrency limiter:** A process-level `p-limit` throttle prevents
 * thundering herd 429s when multiple jobs fire simultaneous requests.
 * Configurable via `vertex.max_concurrent_requests` (default: 2).
 *
 * **Dev cache:** When an `LlmCache` is injected (dev mode), responses
 * are cached by SHA-256 hash of (model + prompt + schema + systemInstruction).
 * Grounded generate calls are NOT cached (web results are time-sensitive).
 *
 * @see docs/specs/17_vertex_ai_wrapper_dev_cache.spec.md §4.1
 * @see docs/functional-spec.md §4.8
 */

import { createHash } from 'node:crypto';
import type { GoogleGenAI } from '@google/genai';
import pLimit from 'p-limit';
import type { LlmCache } from './llm-cache.js';
import { computeCacheKey } from './shared/cache-hash.js';
import type { Logger } from './shared/logger.js';
import { withRetry } from './shared/retry.js';
import type {
	EmbeddingResult,
	GroundedGenerateOptions,
	GroundedGenerateResult,
	StructuredGenerateOptions,
	TextGenerateOptions,
} from './shared/services.js';

// ────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────

/** Configuration for the Vertex AI client wrapper. */
export interface VertexClientOptions {
	/** Gemini model used for every generation and token-count call. */
	model: string;
	/** Client for embedding calls, which may live on another endpoint than Gemini. Default: the main client. */
	embeddingAi?: GoogleGenAI;
	/** Maximum concurrent Vertex AI requests per worker process. Default: 2. */
	maxConcurrentRequests: number;
	/** Hard timeout for a single Vertex request. */
	requestTimeoutMs: number;
	/** LLM response cache (injected in dev mode, undefined in prod). */
	cache?: LlmCache;
	/** Logger instance. */
	logger: Logger;
}

/** Concurrency-limited, cache-aware Vertex AI client. */
export interface VertexClient {
	/** Generate structured output conforming to a JSON schema. */
	generateStructured<T = unknown>(options: StructuredGenerateOptions): Promise<T>;
	/** Generate plain text. */
	generateText(options: TextGenerateOptions): Promise<string>;
	/** Generate text with Google Search grounding (NOT cached). */
	groundedGenerate(options: GroundedGenerateOptions): Promise<GroundedGenerateResult>;
	/** Embed texts into vectors. */
	embed(texts: string[], model: string, dimensions: number): Promise<EmbeddingResult[]>;
	/** Count tokens for the given text against the model's tokenizer. */
	countTokens(text: string): Promise<number>;
}

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────

class VertexRequestTimeoutError extends Error {
	constructor(timeoutMs: number) {
		super(`Vertex request timed out after ${timeoutMs}ms`);
		this.name = 'VertexRequestTimeoutError';
	}
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
	if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
	let timeout: NodeJS.Timeout | undefined;
	const timeoutPromise = new Promise<never>((_, reject) => {
		timeout = setTimeout(() => reject(new VertexRequestTimeoutError(timeoutMs)), timeoutMs);
	});
	return Promise.race([promise, timeoutPromise]).finally(() => {
		if (timeout) clearTimeout(timeout);
	});
}

/**
 * Converts an unknown JSON-parsed value into a plain `Record<string, unknown>`.
 * Returns an empty object if the value is not a plain object.
 */
function toRecord(value: unknown): Record<string, unknown> {
	if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
		return Object.fromEntries(Object.entries(value));
	}
	return {};
}

function hashMedia(media?: Array<{ data: Buffer }>): string[] | undefined {
	return media?.length ? media.map(({ data }) => createHash('sha256').update(data).digest('hex')) : undefined;
}

/**
 * Builds the contents parameter for generateContent.
 * Returns a simple string for text-only, or structured parts for multimodal.
 */
function buildContents(
	prompt: string,
	media?: Array<{ mimeType: string; data: Buffer }>,
): string | Array<{ role: string; parts: Array<Record<string, unknown>> }> {
	if (!media || media.length === 0) {
		return prompt;
	}

	const parts: Array<Record<string, unknown>> = [{ text: prompt }];
	for (const m of media) {
		parts.push({
			inlineData: {
				mimeType: m.mimeType,
				data: m.data.toString('base64'),
			},
		});
	}

	return [{ role: 'user', parts }];
}

// ────────────────────────────────────────────────────────────
// Factory
// ────────────────────────────────────────────────────────────

/**
 * Creates a concurrency-limited, cache-aware Vertex AI client.
 *
 * @param ai - The raw GoogleGenAI SDK instance (from `gcp.ts`).
 * @param options - Client options (concurrency limit, optional cache, logger).
 * @returns A `VertexClient` with all Vertex AI methods.
 */
export function createVertexClient(ai: GoogleGenAI, options: VertexClientOptions): VertexClient {
	const { model: generationModel, embeddingAi = ai, maxConcurrentRequests, requestTimeoutMs, cache, logger } = options;
	const limiter = pLimit(maxConcurrentRequests);

	logger.debug(
		{ model: generationModel, maxConcurrentRequests, requestTimeoutMs, cacheEnabled: cache !== undefined },
		'VertexClient: initialized',
	);

	return {
		async generateStructured<T = unknown>(opts: StructuredGenerateOptions): Promise<T> {
			// Check cache first (if enabled)
			if (cache) {
				const cacheKey = computeCacheKey({
					model: generationModel,
					prompt: opts.prompt,
					schema: opts.schema,
					systemInstruction: opts.systemInstruction,
					media: hashMedia(opts.media),
				});

				const cached = cache.get(cacheKey);
				if (cached) {
					logger.warn(
						{ model: cached.model, tokensSaved: cached.tokens_saved },
						'VertexClient: cache hit (generateStructured)',
					);
					const cachedParsed = JSON.parse(cached.response);
					opts.responseValidator?.(cachedParsed);
					return cachedParsed;
				}

				// Cache miss — make the API call through the limiter
				return limiter(async () => {
					const response = await withRetry(
						async () => {
							const contents = buildContents(opts.prompt, opts.media);
							return withTimeout(
								ai.models.generateContent({
									model: generationModel,
									contents,
									config: {
										responseMimeType: 'application/json',
										responseSchema: opts.schema,
										systemInstruction: opts.systemInstruction,
									},
								}),
								requestTimeoutMs,
							);
						},
						{
							onRetry: (err, attempt, delayMs) => {
								logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying generateStructured');
							},
						},
					);

					const responseText = response.text ?? '{}';
					const tokensSaved = response.usageMetadata?.totalTokenCount ?? 0;

					cache.set(cacheKey, {
						response: responseText,
						model: generationModel,
						tokens_saved: tokensSaved,
					});

					const parsed = JSON.parse(responseText);
					opts.responseValidator?.(parsed);
					return parsed;
				});
			}

			// No cache — just limiter + retry
			return limiter(async () => {
				const response = await withRetry(
					async () => {
						const contents = buildContents(opts.prompt, opts.media);
						return withTimeout(
							ai.models.generateContent({
								model: generationModel,
								contents,
								config: {
									responseMimeType: 'application/json',
									responseSchema: opts.schema,
									systemInstruction: opts.systemInstruction,
								},
							}),
							requestTimeoutMs,
						);
					},
					{
						onRetry: (err, attempt, delayMs) => {
							logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying generateStructured');
						},
					},
				);

				const responseText = response.text ?? '{}';
				const parsed = JSON.parse(responseText);
				opts.responseValidator?.(parsed);
				return parsed;
			});
		},

		async generateText(opts: TextGenerateOptions): Promise<string> {
			// Check cache first (if enabled)
			if (cache) {
				const cacheKey = computeCacheKey({
					model: generationModel,
					prompt: opts.prompt,
					systemInstruction: opts.systemInstruction,
					media: hashMedia(opts.media),
				});

				const cached = cache.get(cacheKey);
				if (cached) {
					logger.warn(
						{ model: cached.model, tokensSaved: cached.tokens_saved },
						'VertexClient: cache hit (generateText)',
					);
					return cached.response;
				}

				return limiter(async () => {
					const response = await withRetry(
						async () => {
							const contents = buildContents(opts.prompt, opts.media);
							return ai.models.generateContent({
								model: generationModel,
								contents,
								config: {
									systemInstruction: opts.systemInstruction,
								},
							});
						},
						{
							onRetry: (err, attempt, delayMs) => {
								logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying generateText');
							},
						},
					);

					const text = response.text ?? '';
					const tokensSaved = response.usageMetadata?.totalTokenCount ?? 0;

					cache.set(cacheKey, {
						response: text,
						model: generationModel,
						tokens_saved: tokensSaved,
					});

					return text;
				});
			}

			return limiter(async () => {
				const response = await withRetry(
					async () => {
						const contents = buildContents(opts.prompt, opts.media);
						return ai.models.generateContent({
							model: generationModel,
							contents,
							config: {
								systemInstruction: opts.systemInstruction,
							},
						});
					},
					{
						onRetry: (err, attempt, delayMs) => {
							logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying generateText');
						},
					},
				);

				return response.text ?? '';
			});
		},

		async groundedGenerate(opts: GroundedGenerateOptions): Promise<GroundedGenerateResult> {
			// Grounded generate is NOT cached — web results are time-sensitive
			return limiter(async () => {
				const response = await withRetry(
					async () => {
						const googleSearchConfig: Record<string, unknown> = {};
						if (opts.excludeDomains && opts.excludeDomains.length > 0) {
							googleSearchConfig.excludeDomains = opts.excludeDomains;
						}

						const requestConfig: Record<string, unknown> = {
							tools: [{ googleSearch: googleSearchConfig }],
							systemInstruction: opts.systemInstruction,
						};

						if (opts.geoBias) {
							requestConfig.toolConfig = {
								retrievalConfig: {
									latLng: opts.geoBias,
								},
							};
						}

						return ai.models.generateContent({
							model: generationModel,
							contents: opts.prompt,
							config: requestConfig,
						});
					},
					{
						onRetry: (err, attempt, delayMs) => {
							logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying groundedGenerate');
						},
					},
				);

				const text = response.text ?? '';
				const metadata = response.candidates?.[0]?.groundingMetadata;
				const groundingMetadata: Record<string, unknown> = metadata
					? toRecord(JSON.parse(JSON.stringify(metadata)))
					: {};

				return { text, groundingMetadata };
			});
		},

		async embed(texts: string[], model: string, dimensions: number): Promise<EmbeddingResult[]> {
			if (texts.length === 0) {
				return [];
			}

			// Check cache for embeddings (if enabled)
			if (cache) {
				const cacheKey = computeCacheKey({
					model,
					prompt: JSON.stringify(texts),
					schema: { outputDimensionality: dimensions },
				});

				const cached = cache.get(cacheKey);
				if (cached) {
					logger.warn(
						{ model: cached.model, tokensSaved: cached.tokens_saved, textCount: texts.length },
						'VertexClient: cache hit (embed)',
					);
					return JSON.parse(cached.response);
				}

				return limiter(async () => {
					const response = await withRetry(
						async () => {
							return withTimeout(
								embeddingAi.models.embedContent({
									model,
									contents: texts,
									config: {
										outputDimensionality: dimensions,
									},
								}),
								requestTimeoutMs,
							);
						},
						{
							onRetry: (err, attempt, delayMs) => {
								logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying embed');
							},
						},
					);

					const embeddings = response.embeddings ?? [];
					const results: EmbeddingResult[] = texts.map((text, i) => ({
						text,
						vector: embeddings[i]?.values ?? [],
					}));

					cache.set(cacheKey, {
						response: JSON.stringify(results),
						model,
						tokens_saved: texts.length, // Approximate: 1 token per text for tracking
					});

					return results;
				});
			}

			return limiter(async () => {
				const response = await withRetry(
					async () => {
						return withTimeout(
							embeddingAi.models.embedContent({
								model,
								contents: texts,
								config: {
									outputDimensionality: dimensions,
								},
							}),
							requestTimeoutMs,
						);
					},
					{
						onRetry: (err, attempt, delayMs) => {
							logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying embed');
						},
					},
				);

				const embeddings = response.embeddings ?? [];
				return texts.map((text, i) => ({
					text,
					vector: embeddings[i]?.values ?? [],
				}));
			});
		},

		async countTokens(text: string): Promise<number> {
			return limiter(async () => {
				const response = await withRetry(
					async () => {
						return ai.models.countTokens({
							model: generationModel,
							contents: text,
						});
					},
					{
						onRetry: (err, attempt, delayMs) => {
							logger.warn({ err, attempt, delayMs }, 'VertexClient: retrying countTokens');
						},
					},
				);
				return response.totalTokens ?? 0;
			});
		},
	};
}
