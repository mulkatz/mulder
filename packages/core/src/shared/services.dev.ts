/**
 * Dev-mode service implementations backed by the `fixtures/` directory.
 *
 * These classes implement the service interfaces from `services.ts` and
 * return pre-recorded GCP API responses for local development and testing.
 * No GCP calls, no cost, deterministic results.
 *
 * @see docs/specs/11_service_abstraction.spec.md §4.2
 * @see docs/functional-spec.md §4.5, §9.1
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { PDFParse } from 'pdf-parse';
import type { MulderConfig } from '../config/types.js';
import { createEmailExtractorService } from './email-extractor.js';
import type { Logger } from './logger.js';
import { createOfficeDocumentExtractorService } from './office-document-extractor.js';
import type {
	CreateStorageUploadSessionOptions,
	DocumentAiProcessOptions,
	DocumentAiResult,
	DocumentAiService,
	EmbeddingResult,
	EmbeddingService,
	FirestoreService,
	GroundedGenerateOptions,
	GroundedGenerateResult,
	LlmService,
	Services,
	StorageListResult,
	StorageObjectMetadata,
	StorageService,
	StorageUploadSession,
	StructuredGenerateOptions,
	TextGenerateOptions,
} from './services.js';
import { createSpreadsheetExtractorService } from './spreadsheet-extractor.js';
import { createUrlExtractorService } from './url-extractor.js';
import { createUrlFetcherService } from './url-fetcher.js';
import { createUrlRendererService } from './url-renderer.js';

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────

/**
 * Parses a JSON string and returns it typed as `Record<string, unknown>`.
 * Returns an empty object if the parsed value is not a plain object.
 */
function parseJsonRecord(raw: string): Record<string, unknown> {
	const parsed: unknown = JSON.parse(raw);
	if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
		// Re-construct via Object.entries to get a proper Record<string, unknown>
		return Object.fromEntries(Object.entries(parsed));
	}
	return {};
}

/**
 * Returns an empty object typed for generic dev-mode stub responses.
 * Uses JSON.parse to produce the correct type without explicit assertions
 * (external API mock pattern).
 */
function emptyStubResponse<T>(): T {
	return JSON.parse('{}');
}

/**
 * Safely reads a nested property from an unknown value.
 * Returns `undefined` if the path doesn't exist or any intermediate is not an object.
 */
function getNestedProperty(obj: unknown, ...keys: string[]): unknown {
	let current: unknown = obj;
	for (const key of keys) {
		if (current === null || current === undefined || typeof current !== 'object' || Array.isArray(current)) {
			return undefined;
		}
		current = Object.getOwnPropertyDescriptor(current, key)?.value;
	}
	return current;
}

/**
 * Extracts enum values from a JSON Schema's array items.
 *
 * Navigates: `schema.properties[arrayProp].items.properties[fieldProp].enum`
 * Returns the enum values as a string array, or an empty array if the path
 * doesn't exist or is not an array.
 */
function extractEnumValues(schema: Record<string, unknown>, arrayProp: string, fieldProp: string): string[] {
	const enumValues = getNestedProperty(schema, 'properties', arrayProp, 'items', 'properties', fieldProp, 'enum');
	if (Array.isArray(enumValues)) {
		return enumValues.filter((v): v is string => typeof v === 'string');
	}

	const root = getNestedProperty(schema, 'properties', arrayProp);
	return findNestedEnumValues(root, fieldProp);
}

function findNestedEnumValues(value: unknown, fieldProp: string): string[] {
	if (value === null || value === undefined || typeof value !== 'object') {
		return [];
	}

	if (Array.isArray(value)) {
		for (const item of value) {
			const found = findNestedEnumValues(item, fieldProp);
			if (found.length > 0) return found;
		}
		return [];
	}

	const field = Object.getOwnPropertyDescriptor(value, fieldProp)?.value;
	if (field && typeof field === 'object' && !Array.isArray(field)) {
		const enumValues = Object.getOwnPropertyDescriptor(field, 'enum')?.value;
		if (Array.isArray(enumValues)) {
			return enumValues.filter((v): v is string => typeof v === 'string');
		}
	}

	for (const nested of Object.values(value)) {
		const found = findNestedEnumValues(nested, fieldProp);
		if (found.length > 0) return found;
	}
	return [];
}

function arrayItemRequiresProperty(schema: Record<string, unknown>, arrayProp: string, fieldProp: string): boolean {
	const required = getNestedProperty(schema, 'properties', arrayProp, 'items', 'required');
	return Array.isArray(required) && required.some((value) => value === fieldProp);
}

function extractCredibilityDimensionIds(prompt: string): string[] {
	const section = prompt.split('## Configured dimensions')[1]?.split('\n## ')[0] ?? '';
	return section
		.split('\n')
		.map((line) => line.match(/^\s*-\s*([A-Za-z0-9_-]+)\s*:/)?.[1])
		.filter((id): id is string => typeof id === 'string' && id.length > 0);
}

function devSensitivityFixture(reason: string): Record<string, unknown> {
	return {
		level: 'internal',
		reason,
		pii_types: [],
		declassify_date: null,
	};
}

function slugify(value: string): string {
	return (
		value
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'entity'
	);
}

function contentTypeForBucketPath(bucketPath: string): string {
	const lowerPath = bucketPath.toLowerCase();
	if (lowerPath.endsWith('.pdf')) return 'application/pdf';
	if (lowerPath.endsWith('.png')) return 'image/png';
	if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) return 'image/jpeg';
	if (lowerPath.endsWith('.tif') || lowerPath.endsWith('.tiff')) return 'image/tiff';
	if (lowerPath.endsWith('.txt')) return 'text/plain';
	if (lowerPath.endsWith('.md') || lowerPath.endsWith('.markdown')) return 'text/markdown';
	if (lowerPath.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
	if (lowerPath.endsWith('.csv')) return 'text/csv';
	if (lowerPath.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
	if (lowerPath.endsWith('.eml')) return 'message/rfc822';
	if (lowerPath.endsWith('.msg')) return 'application/vnd.ms-outlook';
	return 'application/octet-stream';
}

type GroundingFixtureScenario = 'accepted' | 'invalid-coordinates' | 'invalid-date';

function resolveGroundingFixtureScenario(entityName: string): GroundingFixtureScenario {
	const normalizedName = entityName.trim().toLowerCase();
	if (normalizedName.includes('invalid-coordinate') || normalizedName.includes('invalid coordinate')) {
		return 'invalid-coordinates';
	}
	if (normalizedName.includes('invalid-date') || normalizedName.includes('invalid date')) {
		return 'invalid-date';
	}
	return 'accepted';
}

// ────────────────────────────────────────────────────────────
// Dev Storage Service
// ────────────────────────────────────────────────────────────

/**
 * Dev storage with write/read path separation.
 *
 * - **Writes** always go to `storagePath` (`.local/storage/`) — runtime data
 *   that is gitignored and never pollutes the checked-in fixtures directory.
 * - **Reads** try `storagePath` first, then fall back to `fixturesPath`
 *   (`fixtures/`) for pre-recorded test data.
 */
class DevStorageService implements StorageService {
	private readonly storagePath: string;
	private readonly fixturesPath: string;
	private readonly logger: Logger;

	constructor(storagePath: string, fixturesPath: string, logger: Logger) {
		this.storagePath = storagePath;
		this.fixturesPath = fixturesPath;
		this.logger = logger;
	}

	/** Resolve a read path: prefer storagePath, fall back to fixturesPath. */
	private resolvePath(bucketPath: string): string {
		const primary = join(this.storagePath, bucketPath);
		if (existsSync(primary)) return primary;
		const fallback = join(this.fixturesPath, bucketPath);
		if (existsSync(fallback)) return fallback;
		return primary; // Return primary even if missing — let caller handle the error
	}

	async upload(bucketPath: string, content: Buffer | string, _contentType?: string): Promise<void> {
		const fullPath = join(this.storagePath, bucketPath);
		const dir = fullPath.substring(0, fullPath.lastIndexOf('/'));
		mkdirSync(dir, { recursive: true });
		writeFileSync(fullPath, content);
		this.logger.debug({ bucketPath }, 'DevStorageService: uploaded');
	}

	buildUri(bucketPath: string): string {
		return `dev://storage/${bucketPath}`;
	}

	async createUploadSession(
		bucketPath: string,
		_options: CreateStorageUploadSessionOptions,
	): Promise<StorageUploadSession> {
		this.logger.debug({ bucketPath }, 'DevStorageService: created upload session');
		return {
			url: `/api/uploads/documents/dev-upload?storage_path=${encodeURIComponent(bucketPath)}`,
			method: 'PUT',
			headers: {},
			transport: 'dev_proxy',
			expiresAt: null,
		};
	}

	async download(bucketPath: string): Promise<Buffer> {
		const fullPath = this.resolvePath(bucketPath);
		this.logger.debug({ bucketPath, fullPath }, 'DevStorageService: downloading');
		return readFileSync(fullPath);
	}

	async getMetadata(bucketPath: string): Promise<StorageObjectMetadata | null> {
		const fullPath = this.resolvePath(bucketPath);
		if (!existsSync(fullPath)) {
			this.logger.debug({ bucketPath }, 'DevStorageService: metadata missing');
			return null;
		}

		const stats = statSync(fullPath);
		return {
			sizeBytes: stats.size,
			contentType: contentTypeForBucketPath(bucketPath),
		};
	}

	async exists(bucketPath: string): Promise<boolean> {
		const primary = join(this.storagePath, bucketPath);
		const fallback = join(this.fixturesPath, bucketPath);
		const result = existsSync(primary) || existsSync(fallback);
		this.logger.debug({ bucketPath, exists: result }, 'DevStorageService: checking existence');
		return result;
	}

	async list(prefix: string): Promise<StorageListResult> {
		// Merge results from both storagePath and fixturesPath
		const allPaths = new Set<string>();
		for (const basePath of [this.storagePath, this.fixturesPath]) {
			const fullPath = join(basePath, prefix);
			if (!existsSync(fullPath)) continue;
			const entries = readdirSync(fullPath, { recursive: true, withFileTypes: true });
			for (const entry of entries) {
				if (!entry.isFile()) continue;
				const relativePath = relative(basePath, entry.parentPath).replaceAll('\\', '/');
				allPaths.add(relativePath ? `${relativePath}/${entry.name}` : entry.name);
			}
		}
		const paths = [...allPaths].sort();
		this.logger.debug({ prefix, count: paths.length }, 'DevStorageService: listing');
		return { paths };
	}

	async delete(bucketPath: string): Promise<void> {
		// Only delete from storagePath — never touch fixtures
		const fullPath = join(this.storagePath, bucketPath);
		if (existsSync(fullPath)) {
			unlinkSync(fullPath);
		}
		this.logger.debug({ bucketPath }, 'DevStorageService: deleted');
	}
}

// ────────────────────────────────────────────────────────────
// Dev Document AI Service
// ────────────────────────────────────────────────────────────

/** Builds a minimal Document AI result from the text embedded in a PDF. */
async function embeddedPdfTextAsDocument(pdf: Buffer): Promise<Record<string, unknown>> {
	const parser = new PDFParse({ data: new Uint8Array(pdf) });
	try {
		const result = await parser.getText({ pageJoiner: '' });
		let text = '';
		const pages = result.pages.map((page) => {
			const startIndex = text.length;
			text += page.text;
			const textAnchor = { textSegments: [{ startIndex, endIndex: text.length }] };
			return {
				layout: { confidence: 0.9 },
				paragraphs: page.text.trim() ? [{ layout: { confidence: 0.9, textAnchor } }] : [],
			};
		});
		return { text, pages };
	} finally {
		await parser.destroy();
	}
}

/**
 * Returns pre-recorded Document AI JSON from `fixtures/extracted/`.
 */
class DevDocumentAiService implements DocumentAiService {
	private readonly basePath: string;
	private readonly logger: Logger;

	constructor(fixturesPath: string, logger: Logger) {
		this.basePath = join(fixturesPath, 'extracted');
		this.logger = logger;
	}

	async processDocument(
		documentContent: Buffer,
		sourceId: string,
		mediaType = 'application/pdf',
		options: DocumentAiProcessOptions = {},
	): Promise<DocumentAiResult> {
		this.logger.debug({ sourceId, mediaType, pages: options.pages }, 'DevDocumentAiService: returning fixture data');

		// Look for a layout.json in the source's fixture directory
		const layoutPath = join(this.basePath, sourceId, 'layout.json');
		if (existsSync(layoutPath)) {
			const document = parseJsonRecord(readFileSync(layoutPath, 'utf-8'));

			// Load page images if they exist
			const pagesDir = join(this.basePath, sourceId, 'pages');
			const pageImages: Buffer[] = [];
			if (existsSync(pagesDir)) {
				const pageFiles = readdirSync(pagesDir)
					.filter((f) => f.endsWith('.png'))
					.sort();
				for (const pageFile of pageFiles) {
					pageImages.push(readFileSync(join(pagesDir, pageFile)));
				}
			}

			return { document, pageImages };
		}

		if (mediaType.startsWith('image/')) {
			const pageImages = mediaType === 'image/png' ? [documentContent] : [];
			return {
				document: {
					text: '',
					pages: [
						{
							layout: { confidence: 0.9 },
							paragraphs: [],
						},
					],
				},
				pageImages,
			};
		}

		// Without a fixture, return the text embedded in the PDF, one paragraph per page.
		// Scanned pages stay textless, but the page count is always real.
		this.logger.debug({ sourceId }, 'DevDocumentAiService: no fixture found, returning embedded PDF text');
		return { document: await embeddedPdfTextAsDocument(documentContent), pageImages: [] };
	}
}

// ────────────────────────────────────────────────────────────
// Dev LLM Service
// ────────────────────────────────────────────────────────────

/**
 * Returns pre-recorded Gemini responses from fixtures.
 * For structured output, looks in `fixtures/entities/` and `fixtures/segments/`.
 *
 * Detects known schemas (segmentation, entity extraction) by inspecting the
 * JSON Schema properties and returns appropriate fixture data.
 */
class DevLlmService implements LlmService {
	private readonly logger: Logger;

	constructor(_fixturesPath: string, logger: Logger) {
		this.logger = logger;
	}

	async generateStructured<T = unknown>(options: StructuredGenerateOptions): Promise<T> {
		const properties = options.schema.properties;
		const hasProperty = (name: string): boolean =>
			properties !== null &&
			properties !== undefined &&
			typeof properties === 'object' &&
			!Array.isArray(properties) &&
			name in properties;

		let result: T;

		if (
			options.prompt.includes('Translate this extracted story.') ||
			(hasProperty('markdown') && hasProperty('entity_mentions'))
		) {
			this.logger.debug('DevLlmService: generateStructured — returning translated story fixture');
			result = JSON.parse(
				JSON.stringify({
					title: 'Dev Translation Story',
					subtitle: null,
					markdown: '# Dev Translation Story\n\nTranslated story fixture content.',
					entity_mentions: [],
				}),
			);
		} else if (hasProperty('suggested')) {
			this.logger.debug('DevLlmService: generateStructured — returning intake enrichment fixture');
			result = JSON.parse(
				JSON.stringify({
					suggested: {
						provenance: {
							original_source: {
								source_type: 'other',
								description: 'AI-suggested description based on the uploaded file preview.',
							},
							authenticity: {
								status: 'unverified',
								notes: 'AI suggestion; verify before completing provenance.',
							},
						},
						expected_sensitivity: {
							level: 'internal',
							reason: 'AI suggestion based on limited intake metadata; review before completion.',
							pii_types: [],
						},
					},
					field_confidence: {
						'provenance.original_source.description': 0.45,
						'expected_sensitivity.level': 0.35,
					},
					warnings: ['Review all AI-suggested provenance before upload completion.'],
				}),
			);
		}
		// Detect segmentation schema by checking for a 'stories' property in the JSON Schema
		else if (hasProperty('stories')) {
			this.logger.debug('DevLlmService: generateStructured — returning segmentation fixture');
			result = JSON.parse(
				JSON.stringify({
					stories: [
						{
							title: 'Dev Mode Test Story',
							subtitle: null,
							language: 'en',
							category: 'article',
							page_start: 1,
							page_end: 1,
							date_references: [],
							geographic_references: [],
							confidence: 0.95,
							content_markdown: '# Dev Mode Test Story\n\nThis is a test story generated by the dev LLM service.',
						},
					],
				}),
			);
		}
		// Detect entity extraction schema by checking for 'entities' property
		else if (hasProperty('entities')) {
			this.logger.debug('DevLlmService: generateStructured — returning entity extraction fixture');

			// Extract valid entity types and relationship types from the JSON Schema
			const entityTypes = extractEnumValues(options.schema, 'entities', 'type');
			const effectiveEntityTypes = entityTypes.length > 0 ? entityTypes : ['person'];
			const relationshipTypes = extractEnumValues(options.schema, 'relationships', 'relationship_type');
			const requiresEntitySensitivity = arrayItemRequiresProperty(options.schema, 'entities', 'sensitivity');
			const requiresRelationshipSensitivity = arrayItemRequiresProperty(options.schema, 'relationships', 'sensitivity');
			const requiresAssertionSensitivity = arrayItemRequiresProperty(options.schema, 'assertions', 'sensitivity');

			// Build entities using valid types from the schema
			const entities: Array<Record<string, unknown>> = [];
			if (effectiveEntityTypes.includes('person')) {
				const entity: Record<string, unknown> = {
					name: 'Dev Test Person',
					type: 'person',
					confidence: 0.9,
					attributes: { role: 'researcher' },
					mentions: ['Dev Test Person'],
				};
				if (requiresEntitySensitivity) {
					entity.sensitivity = devSensitivityFixture('dev_mode_fixture');
				}
				entities.push(entity);
			}
			if (effectiveEntityTypes.includes('location')) {
				const entity: Record<string, unknown> = {
					name: 'Dev Test Location',
					type: 'location',
					confidence: 0.85,
					attributes: { region: 'Europe' },
					mentions: ['Dev Test Location'],
				};
				if (requiresEntitySensitivity) {
					entity.sensitivity = devSensitivityFixture('dev_mode_fixture');
				}
				entities.push(entity);
			}
			// Fallback: if neither person nor location is in schema, use the first available type
			if (entities.length === 0 && effectiveEntityTypes.length > 0) {
				const entity: Record<string, unknown> = {
					name: 'Dev Test Entity',
					type: effectiveEntityTypes[0],
					confidence: 0.9,
					attributes: {},
					mentions: ['Dev Test Entity'],
				};
				if (requiresEntitySensitivity) {
					entity.sensitivity = devSensitivityFixture('dev_mode_fixture');
				}
				entities.push(entity);
			}

			// Build relationships only if we have a valid relationship type and two entities
			const relationships: Array<Record<string, unknown>> = [];
			if (entities.length >= 2 && relationshipTypes.length > 0) {
				const relationship: Record<string, unknown> = {
					source_entity: String(entities[0].name),
					target_entity: String(entities[1].name),
					relationship_type: relationshipTypes[0],
					confidence: 0.8,
				};
				if (requiresRelationshipSensitivity) {
					relationship.sensitivity = devSensitivityFixture('dev_mode_fixture');
				}
				relationships.push(relationship);
			}

			const assertions: Array<Record<string, unknown>> = [];
			if (hasProperty('assertions')) {
				const assertion: Record<string, unknown> = {
					content: 'Dev mode fixture records a classified observation from the story text.',
					assertion_type: 'observation',
					confidence_metadata: {
						witness_count: null,
						measurement_based: false,
						contemporaneous: false,
						corroborated: false,
						peer_reviewed: false,
						author_is_interpreter: false,
					},
					classification_provenance: 'llm_auto',
					entity_names: entities.map((entity) => String(entity.name)),
				};
				if (requiresAssertionSensitivity) {
					assertion.sensitivity = devSensitivityFixture('dev_mode_fixture');
				}
				assertions.push(assertion);
			}

			result = JSON.parse(
				JSON.stringify(
					hasProperty('assertions') ? { entities, relationships, assertions } : { entities, relationships },
				),
			);
		}
		// Detect source credibility profile schema by checking for source_type + dimensions.
		else if (hasProperty('source_type') && hasProperty('dimensions')) {
			this.logger.debug('DevLlmService: generateStructured — returning source credibility fixture');
			const dimensionIds = extractCredibilityDimensionIds(options.prompt);
			result = JSON.parse(
				JSON.stringify({
					source_type: 'other',
					dimensions: dimensionIds.map((id, index) => ({
						id,
						score: Math.max(0, Math.min(1, 0.5 + index * 0.05)),
						rationale: `Dev mode fixture rationale for ${id}.`,
						evidence_refs: ['dev_mode_fixture'],
						known_factors: [],
					})),
				}),
			);
		}
		// Detect entity resolution schema by checking for 'same_entity' property
		else if (hasProperty('same_entity')) {
			this.logger.debug('DevLlmService: generateStructured — returning entity resolution fixture');
			result = JSON.parse(
				JSON.stringify({
					same_entity: false,
					confidence: 0.3,
					reasoning: 'Dev mode stub: entities treated as distinct',
				}),
			);
		}
		// Detect taxonomy bootstrap schema by checking for a 'clusters' property.
		// Returns a single generic cluster so bootstrap can create at least one
		// taxonomy entry per entity type in dev/test mode.
		// See docs/specs/46_taxonomy_bootstrap.spec.md §4.3.
		else if (hasProperty('clusters')) {
			this.logger.debug('DevLlmService: generateStructured — returning taxonomy bootstrap fixture');
			result = JSON.parse(
				JSON.stringify({
					clusters: [
						{
							canonical: 'Dev Test Entity',
							aliases: ['Dev Test Alias'],
						},
					],
				}),
			);
		}
		// Detect re-ranking schema by checking for a 'rankings' property.
		// Dev mode cannot inspect prompt text to extract passage IDs, so it
		// returns an empty rankings array. The reranker contract assigns a
		// fallback score to all passages when none are in the response, which
		// makes dev-mode behavior effectively passthrough (RRF order preserved).
		// See docs/specs/41_llm_reranking.spec.md §4.5.
		else if (hasProperty('rankings')) {
			this.logger.debug('DevLlmService: generateStructured — returning rerank fixture (empty rankings)');
			result = JSON.parse(JSON.stringify({ rankings: [] }));
		} else if (hasProperty('is_conflict')) {
			this.logger.debug('DevLlmService: generateStructured — returning assertion conflict fixture');
			result = JSON.parse(
				JSON.stringify({
					is_conflict: true,
					conflict_type: 'factual',
					severity: 'significant',
					severity_rationale: 'Dev mode fixture treats the two assertion claims as meaningfully contradictory.',
					confidence: 0.84,
					claim_a: 'Dev mode fixture claim A.',
					claim_b: 'Dev mode fixture claim B.',
				}),
			);
		} else {
			if (hasProperty('verdict')) {
				this.logger.debug('DevLlmService: generateStructured — returning contradiction resolution fixture');
				result = JSON.parse(
					JSON.stringify({
						verdict: 'confirmed',
						winning_claim: 'A',
						confidence: 0.84,
						explanation:
							'Dev mode fixture selected claim A based on stronger source context and a more specific attribute statement.',
						conflict_type: 'factual',
						severity: 'significant',
						severity_rationale: 'Dev mode fixture keeps contradiction severity significant.',
						resolution_type: 'genuinely_contradictory',
						evidence_refs: ['dev_mode_fixture'],
					}),
				);
			} else {
				this.logger.debug('DevLlmService: generateStructured called (returning empty object)');
				result = emptyStubResponse<T>();
			}
		}

		// Call responseValidator if provided, matching production behavior
		if (options.responseValidator) {
			const validated: unknown = options.responseValidator(result);
			// Use JSON round-trip to produce the correct generic type without `as` assertion
			result = JSON.parse(JSON.stringify(validated));
		}

		return result;
	}

	async generateText(options: TextGenerateOptions): Promise<string> {
		if (options.prompt.includes('You are translating a Mulder source document for reading access.')) {
			this.logger.debug('DevLlmService: generateText — returning translation fixture');
			const targetMatch = options.prompt.match(/Target language:\s*([^\n]+)/i);
			const targetLanguage = targetMatch?.[1]?.trim() ?? 'en';
			return `# Dev Translation (${targetLanguage})\n\nTranslated fixture content.`;
		}

		this.logger.debug('DevLlmService: generateText called (returning empty string)');
		return '';
	}

	async groundedGenerate(options: GroundedGenerateOptions): Promise<GroundedGenerateResult> {
		const typeMatch = options.prompt.match(/## Entity type\s+([^\n]+)/i);
		const nameMatch = options.prompt.match(/## Entity name\s+([^\n]+)/i);
		const entityType = typeMatch?.[1]?.trim().toLowerCase() ?? 'entity';
		const entityName = nameMatch?.[1]?.trim() ?? 'Dev Test Entity';
		const fixtureScenario = resolveGroundingFixtureScenario(entityName);

		let coordinates: Record<string, number> | null = null;
		let attributes: Record<string, unknown> = {
			description: `Grounded context for ${entityName}`,
			place_type: null,
			region: null,
			active_dates: [],
			key_affiliations: [],
			founding_date: null,
			verified_date: null,
		};

		if (entityType === 'location') {
			coordinates = { lat: 52.52, lng: 13.405 };
			attributes = {
				...attributes,
				place_type: 'city',
				region: 'Berlin',
			};
		} else if (entityType === 'person') {
			attributes = {
				...attributes,
				key_affiliations: ['Dev Research Group'],
				active_dates: ['1999-01-01/2005-12-31'],
			};
		} else if (entityType === 'organization') {
			attributes = {
				...attributes,
				founding_date: '2001-01-01',
			};
		} else if (entityType === 'event') {
			attributes = {
				...attributes,
				verified_date: '2024-01-01',
			};
		}

		if (fixtureScenario === 'invalid-coordinates') {
			coordinates = { lat: 95, lng: 13.405 };
		} else if (fixtureScenario === 'invalid-date') {
			attributes = {
				...attributes,
				verified_date: '2999-12-31',
			};
		}

		this.logger.debug(
			{ entityName, entityType, fixtureScenario },
			'DevLlmService: groundedGenerate returning deterministic fixture',
		);

		return {
			text: JSON.stringify({
				summary: `Grounded summary for ${entityName}`,
				confidence: 0.86,
				coordinates,
				attributes,
			}),
			groundingMetadata: {
				webSearchQueries: [entityName],
				excludedDomains: options.excludeDomains ?? [],
				geoBias: options.geoBias ?? null,
				groundingChunks: [
					{
						web: {
							uri: `https://example.com/${slugify(entityName)}`,
							title: `${entityName} reference`,
							domain: 'example.com',
						},
					},
				],
				groundingSupports: [
					{
						confidenceScores: [0.86],
					},
				],
			},
		};
	}

	async countTokens(text: string): Promise<number> {
		// Conservative dev-mode estimate: chars/2 over-counts so dev pipelines
		// split aggressively rather than under-splitting and risking truncation
		// when promoted to a real Vertex tokenizer call in prod.
		this.logger.debug({ chars: text.length }, 'DevLlmService: countTokens called (chars/2 fallback)');
		return Math.ceil(text.length / 2);
	}
}

// ────────────────────────────────────────────────────────────
// Dev Embedding Service
// ────────────────────────────────────────────────────────────

/**
 * Returns deterministic word-count vectors, so texts that share words are similar.
 * Never returns a zero vector: its cosine distance is NaN, which breaks vector search.
 */
class DevEmbeddingService implements EmbeddingService {
	private readonly logger: Logger;

	/** Dimensionality matching text-embedding-004 default. */
	private static readonly VECTOR_DIM = 768;

	constructor(_fixturesPath: string, logger: Logger) {
		this.logger = logger;
	}

	async embed(texts: string[]): Promise<EmbeddingResult[]> {
		this.logger.debug({ textCount: texts.length }, 'DevEmbeddingService: returning word-count vectors');

		return texts.map((text) => ({
			text,
			vector: this.toWordCountVector(text),
		}));
	}

	private toWordCountVector(text: string): number[] {
		const vector = new Array<number>(DevEmbeddingService.VECTOR_DIM).fill(0);
		// The first slot is a small constant that keeps texts without words comparable.
		vector[0] = 0.01;
		for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
			const slot = 1 + (createHash('sha256').update(word).digest().readUInt32BE() % (vector.length - 1));
			vector[slot] += 1;
		}
		return vector;
	}
}

// ────────────────────────────────────────────────────────────
// Dev Firestore Service
// ────────────────────────────────────────────────────────────

/**
 * No-op implementation — logs instead of writing.
 * Firestore is an observability projection; dev mode doesn't need it.
 */
class DevFirestoreService implements FirestoreService {
	private readonly logger: Logger;
	private readonly store: Map<string, Record<string, unknown>>;

	constructor(logger: Logger) {
		this.logger = logger;
		this.store = new Map();
	}

	async setDocument(collection: string, documentId: string, data: Record<string, unknown>): Promise<void> {
		const key = `${collection}/${documentId}`;
		this.store.set(key, data);
		this.logger.debug({ collection, documentId }, 'DevFirestoreService: setDocument (in-memory)');
	}

	async getDocument(collection: string, documentId: string): Promise<Record<string, unknown> | null> {
		const key = `${collection}/${documentId}`;
		const result = this.store.get(key) ?? null;
		this.logger.debug({ collection, documentId, found: result !== null }, 'DevFirestoreService: getDocument');
		return result;
	}
}

// ────────────────────────────────────────────────────────────
// Factory
// ────────────────────────────────────────────────────────────

/**
 * Creates dev-mode service implementations backed by the `fixtures/` directory.
 *
 * @param config - The Mulder configuration (used to resolve project root).
 * @param logger - Logger instance for debug output.
 * @returns A `Services` bundle with all fixture-based implementations.
 */
export function createDevServices(_config: MulderConfig, logger: Logger): Services {
	// fixtures/ = checked-in test data (read-only, deterministic)
	// .local/storage/ = runtime data from dev-mode pipeline runs (gitignored)
	const fixturesPath = join(process.cwd(), 'fixtures');
	const storagePath = process.env.MULDER_TEST_STORAGE_ROOT
		? resolve(process.env.MULDER_TEST_STORAGE_ROOT)
		: join(process.cwd(), '.local', 'storage');

	logger.debug({ fixturesPath, storagePath }, 'Creating dev-mode services');

	return {
		storage: new DevStorageService(storagePath, fixturesPath, logger),
		documentAi: new DevDocumentAiService(fixturesPath, logger),
		officeDocuments: createOfficeDocumentExtractorService(logger),
		spreadsheets: createSpreadsheetExtractorService(),
		emails: createEmailExtractorService(),
		urls: createUrlFetcherService(),
		urlRenderers: createUrlRendererService(),
		urlExtractors: createUrlExtractorService(),
		llm: new DevLlmService(fixturesPath, logger),
		embedding: new DevEmbeddingService(fixturesPath, logger),
		firestore: new DevFirestoreService(logger),
	};
}
