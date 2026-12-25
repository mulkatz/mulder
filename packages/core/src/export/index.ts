/**
 * Exports of the knowledge base, shared by the CLI and the API.
 *
 * With `maxSensitivityLevel` set, nothing above that level is exported. That includes edges
 * which are visible themselves but point at an entity that is not.
 *
 * @see docs/specs/53_export_commands.spec.md
 */

import type pg from 'pg';
import { countChunks } from '../database/repositories/chunk.repository.js';
import { findAllEdges } from '../database/repositories/edge.repository.js';
import type { EdgeType, EntityEdge } from '../database/repositories/edge.types.js';
import { countEntities, findAllEntities } from '../database/repositories/entity.repository.js';
import { findAliasesByEntityId } from '../database/repositories/entity-alias.repository.js';
import { countSources } from '../database/repositories/source.repository.js';
import { findAllStories } from '../database/repositories/story.repository.js';
import type { StoryStatus } from '../database/repositories/story.types.js';
import { findEntitiesByStoryId } from '../database/repositories/story-entity.repository.js';
import { countProcessedSources } from '../database/repositories/taxonomy.repository.js';
import { presentCorroborationScore } from '../shared/corroboration.js';
import type { SensitivityLevel } from '../shared/sensitivity.js';
import {
	type DataReliability,
	formatEvidenceCsv,
	formatEvidenceJson,
	formatEvidenceMarkdown,
} from './format-evidence.js';
import {
	formatGraphCsv,
	formatGraphCypher,
	formatGraphJson,
	formatGraphMl,
	type GraphExportEdge,
	type GraphExportNode,
} from './format-graph.js';
import { formatStoriesCsv, formatStoriesJson, formatStoriesMarkdown, type StoryExport } from './format-stories.js';

const EXPORT_ROW_LIMIT = 100_000;

const GRAPH_FORMATTERS = {
	json: formatGraphJson,
	csv: formatGraphCsv,
	graphml: formatGraphMl,
	cypher: formatGraphCypher,
};
const STORY_FORMATTERS = { json: formatStoriesJson, csv: formatStoriesCsv, markdown: formatStoriesMarkdown };
const EVIDENCE_FORMATTERS = { json: formatEvidenceJson, csv: formatEvidenceCsv, markdown: formatEvidenceMarkdown };

export type GraphExportFormat = keyof typeof GRAPH_FORMATTERS;
export type StoryExportFormat = keyof typeof STORY_FORMATTERS;
export type EvidenceExportFormat = keyof typeof EVIDENCE_FORMATTERS;

export interface ExportResult {
	output: string;
	/** Exported records: entities and edges, stories, or evidence rows. */
	count: number;
}

export interface EvidenceExportResult extends ExportResult {
	dataReliability: DataReliability;
	processedSourceCount: number;
	totalSourceCount: number;
}

function toExportEdge(edge: EntityEdge): GraphExportEdge {
	return {
		id: edge.id,
		sourceEntityId: edge.sourceEntityId,
		targetEntityId: edge.targetEntityId,
		relationship: edge.relationship,
		edgeType: edge.edgeType,
		confidence: edge.confidence,
		storyId: edge.storyId,
		attributes: edge.attributes,
	};
}

function edgesBetween(edges: EntityEdge[], entityIds: ReadonlySet<string>): EntityEdge[] {
	return edges.filter((edge) => entityIds.has(edge.sourceEntityId) && entityIds.has(edge.targetEntityId));
}

export async function exportGraph(
	pool: pg.Pool,
	options: {
		format: GraphExportFormat;
		corroborationThreshold: number;
		type?: string;
		edgeType?: EdgeType;
		maxSensitivityLevel?: SensitivityLevel;
	},
): Promise<ExportResult> {
	const { maxSensitivityLevel, type } = options;
	const [visibleEntities, corpusSize, allEdges] = await Promise.all([
		findAllEntities(pool, { type, limit: EXPORT_ROW_LIMIT, maxSensitivityLevel }),
		countProcessedSources(pool),
		findAllEdges(pool, { edgeType: options.edgeType, limit: EXPORT_ROW_LIMIT, maxSensitivityLevel }),
	]);
	const entities = visibleEntities.filter((entity) => entity.taxonomyStatus !== 'merged');

	let edges = allEdges;
	if (type) {
		edges = edgesBetween(allEdges, new Set(entities.map((entity) => entity.id)));
	} else if (maxSensitivityLevel) {
		edges = edgesBetween(allEdges, new Set(visibleEntities.map((entity) => entity.id)));
	}

	const nodes: GraphExportNode[] = [];
	for (const entity of entities) {
		const aliases = await findAliasesByEntityId(pool, entity.id, { maxSensitivityLevel });
		const corroboration = presentCorroborationScore(entity.corroborationScore, {
			corpusSize,
			threshold: options.corroborationThreshold,
		});
		nodes.push({
			id: entity.id,
			name: entity.name,
			type: entity.type,
			canonicalId: entity.canonicalId,
			corroborationScore: corroboration.score,
			corroborationStatus: corroboration.status,
			sourceCount: entity.sourceCount,
			taxonomyStatus: entity.taxonomyStatus,
			aliases: aliases.map((alias) => alias.alias),
			attributes: entity.attributes,
		});
	}

	return {
		output: GRAPH_FORMATTERS[options.format](nodes, edges.map(toExportEdge)),
		count: nodes.length + edges.length,
	};
}

export async function exportStories(
	pool: pg.Pool,
	options: {
		format: StoryExportFormat;
		sourceId?: string;
		status?: StoryStatus;
		maxSensitivityLevel?: SensitivityLevel;
	},
): Promise<ExportResult> {
	const { maxSensitivityLevel, sourceId, status } = options;
	const stories = await findAllStories(pool, { limit: EXPORT_ROW_LIMIT, sourceId, status, maxSensitivityLevel });
	const rows: StoryExport[] = [];
	for (const story of stories) {
		const [entities, chunkCount] = await Promise.all([
			findEntitiesByStoryId(pool, story.id, { maxSensitivityLevel }),
			countChunks(pool, { storyId: story.id }),
		]);
		rows.push({
			id: story.id,
			sourceId: story.sourceId,
			title: story.title,
			subtitle: story.subtitle,
			language: story.language,
			category: story.category,
			pageStart: story.pageStart,
			pageEnd: story.pageEnd,
			status: story.status,
			chunkCount,
			extractionConfidence: story.extractionConfidence,
			entities: entities.map((entity) => ({
				id: entity.id,
				name: entity.name,
				type: entity.type,
				mentionCount: entity.mentionCount,
			})),
		});
	}

	return { output: STORY_FORMATTERS[options.format](rows), count: rows.length };
}

/**
 * Data reliability from processed source count vs threshold (§5.3 sparse graph degradation).
 */
function computeDataReliability(sourceCount: number, threshold: number): DataReliability {
	const ratio = sourceCount / threshold;
	if (ratio < 0.25) return 'insufficient';
	if (ratio < 0.5) return 'low';
	if (ratio < 1.0) return 'moderate';
	return 'high';
}

export async function exportEvidence(
	pool: pg.Pool,
	options: {
		format: EvidenceExportFormat;
		corroborationThreshold: number;
		maxSensitivityLevel?: SensitivityLevel;
	},
): Promise<EvidenceExportResult> {
	const { corroborationThreshold, maxSensitivityLevel } = options;
	const findEdges = (edgeType: EdgeType) =>
		findAllEdges(pool, { edgeType, limit: EXPORT_ROW_LIMIT, maxSensitivityLevel });
	const [totalEntities, totalSourceCount, processedSourceCount, visibleEntities, ...edgeGroups] = await Promise.all([
		countEntities(pool, { maxSensitivityLevel }),
		countSources(pool),
		countProcessedSources(pool),
		findAllEntities(pool, { limit: EXPORT_ROW_LIMIT, maxSensitivityLevel }),
		findEdges('POTENTIAL_CONTRADICTION'),
		findEdges('CONFIRMED_CONTRADICTION'),
		findEdges('DISMISSED_CONTRADICTION'),
		findEdges('DUPLICATE_OF'),
	]);
	const visibleIds = new Set(visibleEntities.map((entity) => entity.id));
	const [potential, confirmed, dismissed, duplicates] = maxSensitivityLevel
		? edgeGroups.map((edges) => edgesBetween(edges, visibleIds))
		: edgeGroups;
	const contradictions = [...potential, ...confirmed, ...dismissed];

	const context = { corpusSize: processedSourceCount, threshold: corroborationThreshold };
	const scored = visibleEntities.filter(
		(entity) => entity.corroborationScore !== null && entity.taxonomyStatus !== 'merged',
	);
	const average =
		scored.length > 0
			? scored.reduce((sum, entity) => sum + (entity.corroborationScore ?? 0), 0) / scored.length
			: null;
	const summary = presentCorroborationScore(average, context);
	const dataReliability = computeDataReliability(processedSourceCount, corroborationThreshold);

	const output = EVIDENCE_FORMATTERS[options.format]({
		entities: scored.map((entity) => {
			const corroboration = presentCorroborationScore(entity.corroborationScore, context);
			return {
				id: entity.id,
				name: entity.name,
				type: entity.type,
				corroborationScore: corroboration.score,
				corroborationStatus: corroboration.status,
				sourceCount: entity.sourceCount,
			};
		}),
		contradictions: contradictions.map(toExportEdge),
		duplicates: duplicates.map(toExportEdge),
		summary: {
			totalEntities,
			scoredEntities: summary.score !== null ? scored.length : 0,
			avgCorroboration: summary.score,
			corroborationStatus: summary.status,
			contradictionCount: contradictions.length,
			duplicateCount: duplicates.length,
			dataReliability,
		},
	});

	return {
		output,
		count: scored.length + contradictions.length + duplicates.length,
		dataReliability,
		processedSourceCount,
		totalSourceCount,
	};
}
