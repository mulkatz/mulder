/**
 * Read model for the knowledge map: the most connected entities and the links between them.
 */

import type pg from 'pg';
import { allowedSensitivityLevelsForMax } from '../../shared/access-control.js';
import { DATABASE_ERROR_CODES, DatabaseError } from '../../shared/errors.js';
import type { SensitivityLevel } from '../../shared/sensitivity.js';
import { edgeActiveSourceClause } from './edge.repository.js';
import type { EdgeType } from './edge.types.js';
import { entityActiveSourceClause } from './entity.repository.js';

export interface GraphOverviewNode {
	id: string;
	name: string;
	type: string;
	/** Links to other entities that match the filter, including those beyond the node limit. */
	connections: number;
}

export interface GraphOverviewEdge {
	id: string;
	sourceEntityId: string;
	targetEntityId: string;
	relationship: string;
	edgeType: EdgeType;
}

export interface GraphOverview {
	nodes: GraphOverviewNode[];
	edges: GraphOverviewEdge[];
}

const EDGE_LIMIT = 2_000;

/**
 * Links count only when both ends are visible, so neither the ranking nor the numbers
 * reveal entities above `maxSensitivityLevel`. Duplicates and dismissed contradictions
 * are not relationships and are left out.
 */
export async function findGraphOverview(
	pool: pg.Pool,
	options: { limit: number; type?: string; maxSensitivityLevel?: SensitivityLevel },
): Promise<GraphOverview> {
	const params: unknown[] = [];
	const entityConditions = ['e.canonical_id IS NULL', "e.taxonomy_status <> 'merged'", entityActiveSourceClause('e')];
	const edgeConditions = [
		"ee.edge_type NOT IN ('DUPLICATE_OF', 'DISMISSED_CONTRADICTION')",
		'ee.source_entity_id <> ee.target_entity_id',
	];
	if (options.maxSensitivityLevel) {
		params.push(allowedSensitivityLevelsForMax(options.maxSensitivityLevel));
		entityConditions.push(`e.sensitivity_level = ANY($${params.length})`);
		edgeConditions.push(`ee.sensitivity_level = ANY($${params.length})`);
		edgeConditions.push(edgeActiveSourceClause('ee', params.length));
	} else {
		edgeConditions.push(edgeActiveSourceClause('ee'));
	}
	if (options.type) {
		params.push(options.type);
		entityConditions.push(`e.type = $${params.length}`);
	}

	const nodeParams = [...params, options.limit];
	const visible = `
    visible_entities AS MATERIALIZED (
      SELECT e.id, e.name, e.type FROM entities e WHERE ${entityConditions.join(' AND ')}
    ),
    visible_edges AS MATERIALIZED (
      SELECT ee.id, ee.source_entity_id, ee.target_entity_id, ee.relationship, ee.edge_type
      FROM entity_edges ee
      JOIN visible_entities source ON source.id = ee.source_entity_id
      JOIN visible_entities target ON target.id = ee.target_entity_id
      WHERE ${edgeConditions.join(' AND ')}
    )`;

	try {
		const nodes = await pool.query<GraphOverviewNode>(
			`WITH ${visible}
      SELECT entity.id, entity.name, entity.type, COUNT(*)::int AS connections
      FROM visible_edges edge
      JOIN visible_entities entity ON entity.id IN (edge.source_entity_id, edge.target_entity_id)
      GROUP BY entity.id, entity.name, entity.type
      ORDER BY connections DESC, entity.name ASC, entity.id ASC
      LIMIT $${nodeParams.length}`,
			nodeParams,
		);
		const edges = await pool.query<GraphOverviewEdge>(
			`WITH ${visible}
      SELECT id, source_entity_id AS "sourceEntityId", target_entity_id AS "targetEntityId",
        relationship, edge_type AS "edgeType"
      FROM visible_edges
      WHERE source_entity_id = ANY($${params.length + 1}::uuid[]) AND target_entity_id = ANY($${params.length + 1}::uuid[])
      ORDER BY id
      LIMIT ${EDGE_LIMIT}`,
			[...params, nodes.rows.map((node) => node.id)],
		);
		return { nodes: nodes.rows, edges: edges.rows };
	} catch (error: unknown) {
		throw new DatabaseError('Failed to load the graph overview', DATABASE_ERROR_CODES.DB_QUERY_FAILED, {
			cause: error,
			context: { limit: options.limit, type: options.type },
		});
	}
}
