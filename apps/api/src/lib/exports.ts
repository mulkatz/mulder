import {
	createLogger,
	type ExportResult,
	exportEvidence,
	exportGraph,
	exportStories,
	type Logger,
	type SensitivityLevel,
} from '@mulder/core';
import type pg from 'pg';
import type { z } from 'zod';
import type { AuthPrincipal } from '../middleware/auth.js';
import type {
	EvidenceExportQuerySchema,
	GraphExportQuerySchema,
	StoryExportQuerySchema,
} from '../routes/exports.schemas.js';
import {
	actorIdForPrincipal,
	assertOperatorPrincipal,
	resolveApiDataContext,
	resolvePermissionMaxSensitivity,
} from './api-runtime.js';

interface ExportRouteOptions {
	authPrincipal?: AuthPrincipal;
	logger?: Logger;
}

interface ExportScope {
	pool: pg.Pool;
	corroborationThreshold: number;
	maxSensitivityLevel?: SensitivityLevel;
}

/** An export covers the whole knowledge base (§A15: admin only), so every one is logged with who took it. */
async function runExport(
	scope: 'graph' | 'stories' | 'evidence',
	format: string,
	options: ExportRouteOptions,
	run: (context: ExportScope) => Promise<ExportResult>,
): Promise<string> {
	assertOperatorPrincipal(options.authPrincipal, 'exports');
	const { config, pool } = resolveApiDataContext('exports');
	const maxSensitivityLevel = resolvePermissionMaxSensitivity(config, options.authPrincipal, 'exports', 'export');
	const { output, count } = await run({
		pool,
		corroborationThreshold: config.thresholds.corroboration_meaningful,
		maxSensitivityLevel,
	});
	(options.logger ?? createLogger()).info(
		{
			actor: actorIdForPrincipal(options.authPrincipal),
			scope,
			format,
			record_count: count,
			sensitivity_max: maxSensitivityLevel ?? null,
		},
		'Knowledge base exported',
	);
	return output;
}

export function renderGraphExport(
	query: z.infer<typeof GraphExportQuerySchema>,
	options: ExportRouteOptions,
): Promise<string> {
	return runExport('graph', query.format, options, ({ pool, ...context }) =>
		exportGraph(pool, { ...context, format: query.format, type: query.type, edgeType: query.edge_type }),
	);
}

export function renderStoryExport(
	query: z.infer<typeof StoryExportQuerySchema>,
	options: ExportRouteOptions,
): Promise<string> {
	return runExport('stories', query.format, options, ({ pool, maxSensitivityLevel }) =>
		exportStories(pool, {
			format: query.format,
			sourceId: query.source_id,
			status: query.status,
			maxSensitivityLevel,
		}),
	);
}

export function renderEvidenceExport(
	query: z.infer<typeof EvidenceExportQuerySchema>,
	options: ExportRouteOptions,
): Promise<string> {
	return runExport('evidence', query.format, options, ({ pool, ...context }) =>
		exportEvidence(pool, { ...context, format: query.format }),
	);
}
