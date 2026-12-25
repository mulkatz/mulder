import {
	countProcessedSources,
	countTaxonomyEntries,
	createLogger,
	findAllTaxonomyEntries,
	findTaxonomyEntryById,
	findTaxonomyEntryByName,
	type Logger,
	MulderError,
	TAXONOMY_ERROR_CODES,
	type TaxonomyEntry,
	TaxonomyError,
	updateTaxonomyEntry,
} from '@mulder/core';
import { exportTaxonomy, mergeTaxonomy } from '@mulder/taxonomy';
import type { AuthPrincipal } from '../middleware/auth.js';
import type {
	PatchTaxonomyEntryRequest,
	TaxonomyBootstrapAcceptedResponse,
	TaxonomyEntryDetailResponse,
	TaxonomyEntryResponse,
	TaxonomyExportQuery,
	TaxonomyImportRequest,
	TaxonomyImportResponse,
	TaxonomyListQuery,
	TaxonomyListResponse,
} from '../routes/taxonomy.schemas.js';
import { assertOperatorPrincipal, resolveApiDataContext, resolveReadMaxSensitivity } from './api-runtime.js';
import { queueArchiveJob } from './archive-job.js';

interface TaxonomyRouteOptions {
	authPrincipal?: AuthPrincipal;
	logger?: Logger;
}

function taxonomyEntryToResponse(entry: TaxonomyEntry): TaxonomyEntryResponse {
	return {
		id: entry.id,
		canonical_name: entry.canonicalName,
		entity_type: entry.entityType,
		category: entry.category,
		status: entry.status,
		aliases: entry.aliases,
		created_at: entry.createdAt.toISOString(),
		updated_at: entry.updatedAt.toISOString(),
	};
}

/** Queues a taxonomy bootstrap. Confirmed and rejected entries are kept by the job itself. */
export async function requestTaxonomyBootstrap(
	options?: TaxonomyRouteOptions,
): Promise<TaxonomyBootstrapAcceptedResponse> {
	assertOperatorPrincipal(options?.authPrincipal, 'taxonomy bootstrap');
	const { config, pool } = resolveApiDataContext('taxonomy');
	const threshold = config.thresholds.taxonomy_bootstrap;
	const corpusSize = await countProcessedSources(pool);
	if (corpusSize < threshold) {
		throw new MulderError(
			`Taxonomy bootstrap needs at least ${threshold} processed documents, the archive has ${corpusSize}`,
			'TAXONOMY_CORPUS_TOO_SMALL_CONFLICT',
			{ context: { corpus_size: corpusSize, threshold } },
		);
	}
	return await queueArchiveJob(pool, 'taxonomy_bootstrap');
}

export async function patchTaxonomyEntry(
	entryId: string,
	input: PatchTaxonomyEntryRequest,
	options?: TaxonomyRouteOptions,
): Promise<TaxonomyEntryDetailResponse> {
	assertOperatorPrincipal(options?.authPrincipal, 'taxonomy curation');
	const { pool } = resolveApiDataContext('taxonomy');
	const entry = await findTaxonomyEntryById(pool, entryId);
	if (!entry) {
		throw new TaxonomyError(`Taxonomy entry not found: ${entryId}`, TAXONOMY_ERROR_CODES.TAXONOMY_ID_NOT_FOUND);
	}
	if (input.canonical_name && input.canonical_name !== entry.canonicalName) {
		if (await findTaxonomyEntryByName(pool, input.canonical_name, entry.entityType)) {
			throw new MulderError(
				`"${input.canonical_name}" already exists for type "${entry.entityType}"`,
				'TAXONOMY_NAME_CONFLICT',
			);
		}
	}
	const updated = await updateTaxonomyEntry(pool, entryId, {
		canonicalName: input.canonical_name,
		category: input.category,
		status: input.status,
		aliases: input.aliases,
	});
	return { data: taxonomyEntryToResponse(updated) };
}

/** Applies curated YAML. Entries of a listed type that are missing from the file are deleted, so callers preview first. */
export async function importTaxonomyYaml(
	input: TaxonomyImportRequest,
	options?: TaxonomyRouteOptions,
): Promise<TaxonomyImportResponse> {
	assertOperatorPrincipal(options?.authPrincipal, 'taxonomy import');
	const { pool } = resolveApiDataContext('taxonomy');
	try {
		const result = await mergeTaxonomy({
			pool,
			yamlContent: input.yaml,
			dryRun: input.dry_run,
			logger: options?.logger ?? createLogger(),
		});
		return {
			data: {
				created: result.created,
				updated: result.updated,
				deleted: result.deleted,
				unchanged: result.unchanged,
				changes: result.changes.flatMap(({ action, entityType, canonicalName, details }) =>
					action === 'unchanged'
						? []
						: [{ action, entity_type: entityType, canonical_name: canonicalName, details: details ?? null }],
				),
				warnings: result.errors,
			},
		};
	} catch (error) {
		if (error instanceof TaxonomyError && error.code === TAXONOMY_ERROR_CODES.TAXONOMY_DUPLICATE_ENTRY) {
			throw new TaxonomyError(error.message, TAXONOMY_ERROR_CODES.TAXONOMY_VALIDATION_FAILED, { cause: error });
		}
		throw error;
	}
}

export async function listTaxonomyEntries(
	query: TaxonomyListQuery,
	options?: TaxonomyRouteOptions,
): Promise<TaxonomyListResponse> {
	const { config, pool } = resolveApiDataContext('taxonomy');
	resolveReadMaxSensitivity(config, options?.authPrincipal, 'taxonomy');
	const filter = {
		entityType: query.entity_type,
		status: query.status,
		limit: query.limit,
		offset: query.offset,
	};
	const [entries, count] = await Promise.all([
		findAllTaxonomyEntries(pool, filter),
		countTaxonomyEntries(pool, filter),
	]);
	return {
		data: entries.map(taxonomyEntryToResponse),
		meta: {
			count,
			limit: query.limit,
			offset: query.offset,
		},
	};
}

export async function exportTaxonomyYaml(query: TaxonomyExportQuery, options?: TaxonomyRouteOptions): Promise<string> {
	const { config, pool } = resolveApiDataContext('taxonomy');
	resolveReadMaxSensitivity(config, options?.authPrincipal, 'taxonomy export');
	const result = await exportTaxonomy({
		pool,
		typeFilter: query.entity_type,
		logger: options?.logger ?? createLogger(),
	});
	return result.yaml;
}
