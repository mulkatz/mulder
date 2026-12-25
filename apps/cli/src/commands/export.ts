/**
 * CLI command group: `mulder export`.
 *
 * Subcommands:
 * - `graph` — Export knowledge graph (nodes + edges) in json/csv/graphml/cypher
 * - `stories` — Export stories with linked entities in json/csv/markdown
 * - `evidence` — Export evidence report (corroboration, contradictions, duplicates) in json/csv/markdown
 *
 * All data output goes to stdout (pipeable), status messages to stderr.
 * Thin wrapper: parses arguments, loads config, creates pool,
 * calls repository functions, formats output. No business logic here.
 *
 * @see docs/specs/53_export_commands.spec.md
 * @see docs/functional-spec.md §1 (export cmd), §5.3 (sparse graph degradation)
 */

import type {
	EdgeType,
	EvidenceExportFormat as EvidenceFormat,
	GraphExportFormat as GraphFormat,
	StoryExportFormat as StoryFormat,
	StoryStatus,
} from '@mulder/core';
import { closeAllPools, exportEvidence, exportGraph, exportStories, getWorkerPool, loadConfig } from '@mulder/core';
import chalk from 'chalk';
import type { Command } from 'commander';
import { withErrorHandler } from '../lib/errors.js';
import { printError } from '../lib/output.js';

// ────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────

interface GraphCommandOptions {
	format: string;
	filter?: string[];
}

interface StoriesCommandOptions {
	format: string;
	source?: string;
	status?: string;
}

interface EvidenceCommandOptions {
	format: string;
}

interface ParsedFilters {
	type?: string;
	edge?: EdgeType;
}

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────

const GRAPH_FORMATS: ReadonlySet<string> = new Set(['json', 'csv', 'graphml', 'cypher']);
const STORY_FORMATS: ReadonlySet<string> = new Set(['json', 'csv', 'markdown']);
const EVIDENCE_FORMATS: ReadonlySet<string> = new Set(['json', 'csv', 'markdown']);

/** Valid edge type values for filter validation. */
const VALID_EDGE_TYPES: ReadonlySet<string> = new Set([
	'RELATIONSHIP',
	'DUPLICATE_OF',
	'POTENTIAL_CONTRADICTION',
	'CONFIRMED_CONTRADICTION',
	'DISMISSED_CONTRADICTION',
]);

/** Type guard for GraphFormat. */
function isGraphFormat(value: string): value is GraphFormat {
	return GRAPH_FORMATS.has(value);
}

/** Type guard for StoryFormat. */
function isStoryFormat(value: string): value is StoryFormat {
	return STORY_FORMATS.has(value);
}

/** Type guard for EvidenceFormat. */
function isEvidenceFormat(value: string): value is EvidenceFormat {
	return EVIDENCE_FORMATS.has(value);
}

/** Type guard for EdgeType. */
function isEdgeType(value: string): value is EdgeType {
	return VALID_EDGE_TYPES.has(value);
}

/** Valid story status values. */
const VALID_STORY_STATUSES = new Map<string, StoryStatus>([
	['segmented', 'segmented'],
	['enriched', 'enriched'],
	['embedded', 'embedded'],
	['graphed', 'graphed'],
	['analyzed', 'analyzed'],
]);

/** Validates a story status string and returns the typed value. Exits with error if invalid. */
function validateStoryStatus(value: string): StoryStatus {
	const status = VALID_STORY_STATUSES.get(value);
	if (!status) {
		printError(`Invalid story status: "${value}". Valid statuses: segmented, enriched, embedded, graphed, analyzed`);
		process.exit(1);
	}
	return status;
}

/**
 * Parses `--filter key=value` pairs into a structured object.
 * Supports `type=<entity-type>` and `edge=<edge-type>`.
 */
function parseFilters(filters: string[] | undefined): ParsedFilters {
	const result: ParsedFilters = {};
	if (!filters) {
		return result;
	}

	for (const filter of filters) {
		const eqIndex = filter.indexOf('=');
		if (eqIndex === -1) {
			printError(`Invalid filter format: "${filter}". Expected key=value (e.g., type=person)`);
			process.exit(1);
		}
		const key = filter.slice(0, eqIndex);
		const value = filter.slice(eqIndex + 1);

		if (key === 'type') {
			result.type = value;
		} else if (key === 'edge') {
			if (!isEdgeType(value)) {
				printError(
					`Invalid edge type: "${value}". Valid types: RELATIONSHIP, DUPLICATE_OF, POTENTIAL_CONTRADICTION, CONFIRMED_CONTRADICTION, DISMISSED_CONTRADICTION`,
				);
				process.exit(1);
			}
			result.edge = value;
		} else {
			printError(`Unknown filter key: "${key}". Supported keys: type, edge`);
			process.exit(1);
		}
	}

	return result;
}

// ────────────────────────────────────────────────────────────
// Command registration
// ────────────────────────────────────────────────────────────

/**
 * Registers the `export` command group on the given Commander program.
 *
 * Usage:
 * ```
 * mulder export graph    --format json|csv|graphml|cypher [--filter type=<type>] [--filter edge=<edge-type>]
 * mulder export stories  --format json|csv|markdown [--source <id>] [--status <status>]
 * mulder export evidence --format json|csv|markdown
 * ```
 */
export function registerExportCommands(program: Command): void {
	const exportCmd = program.command('export').description('Export knowledge graph data, stories, and evidence reports');

	// ── export graph ──────────────────────────────────────────

	exportCmd
		.command('graph')
		.description('Export knowledge graph (nodes + edges)')
		.option('--format <format>', 'output format: json, csv, graphml, cypher', 'json')
		.option('--filter <filter...>', 'filter by type=<type> or edge=<edge-type>')
		.action(
			withErrorHandler(async (options: GraphCommandOptions) => {
				if (!isGraphFormat(options.format)) {
					printError(`Invalid format: "${options.format}". Valid formats: json, csv, graphml, cypher`);
					process.exit(1);
					return;
				}

				const format = options.format;
				const filters = parseFilters(options.filter);
				const config = loadConfig();

				if (!config.gcp) {
					printError('GCP configuration with cloud_sql is required for export commands');
					process.exit(1);
					return;
				}

				const pool = getWorkerPool(config.gcp.cloud_sql);

				try {
					const { output, count } = await exportGraph(pool, {
						format,
						type: filters.type,
						edgeType: filters.edge,
						corroborationThreshold: config.thresholds.corroboration_meaningful,
					});
					if (count === 0) {
						process.stderr.write(`${chalk.yellow('!')} No data to export — database is empty\n`);
					}
					process.stdout.write(`${output}\n`);
				} finally {
					await closeAllPools();
				}
			}),
		);

	// ── export stories ───────────────────────────────────────

	exportCmd
		.command('stories')
		.description('Export stories with linked entities')
		.option('--format <format>', 'output format: json, csv, markdown', 'json')
		.option('--source <id>', 'filter by source ID')
		.option('--status <status>', 'filter by story status')
		.action(
			withErrorHandler(async (options: StoriesCommandOptions) => {
				if (!isStoryFormat(options.format)) {
					printError(`Invalid format: "${options.format}". Valid formats: json, csv, markdown`);
					process.exit(1);
					return;
				}

				const format = options.format;
				const config = loadConfig();

				if (!config.gcp) {
					printError('GCP configuration with cloud_sql is required for export commands');
					process.exit(1);
					return;
				}

				const pool = getWorkerPool(config.gcp.cloud_sql);

				try {
					const { output, count } = await exportStories(pool, {
						format,
						sourceId: options.source,
						status: options.status ? validateStoryStatus(options.status) : undefined,
					});
					if (count === 0) {
						process.stderr.write(`${chalk.yellow('!')} No stories to export — database is empty\n`);
					}
					process.stdout.write(`${output}\n`);
				} finally {
					await closeAllPools();
				}
			}),
		);

	// ── export evidence ──────────────────────────────────────

	exportCmd
		.command('evidence')
		.description('Export evidence report (corroboration scores, contradictions, duplicates)')
		.option('--format <format>', 'output format: json, csv, markdown', 'json')
		.action(
			withErrorHandler(async (options: EvidenceCommandOptions) => {
				if (!isEvidenceFormat(options.format)) {
					printError(`Invalid format: "${options.format}". Valid formats: json, csv, markdown`);
					process.exit(1);
					return;
				}

				const format = options.format;
				const config = loadConfig();

				if (!config.gcp) {
					printError('GCP configuration with cloud_sql is required for export commands');
					process.exit(1);
					return;
				}

				const pool = getWorkerPool(config.gcp.cloud_sql);

				try {
					const corroborationThreshold = config.thresholds.corroboration_meaningful;
					const result = await exportEvidence(pool, { format, corroborationThreshold });
					if (result.count === 0) {
						process.stderr.write(`${chalk.yellow('!')} No evidence data to export — database is empty\n`);
					}
					if (result.dataReliability === 'insufficient' || result.dataReliability === 'low') {
						process.stderr.write(
							`${chalk.yellow('!')} Data reliability: ${result.dataReliability} (${result.processedSourceCount}/${result.totalSourceCount} processed sources, threshold: ${corroborationThreshold})\n`,
						);
					}
					process.stdout.write(`${result.output}\n`);
				} finally {
					await closeAllPools();
				}
			}),
		);
}
