import type { SensitivityLevel } from '@mulder/core';
import type pg from 'pg';
import { allowedSensitivity } from './api-runtime.js';

export interface EntityReference {
	id: string;
	name: string | null;
}

export interface StoryReference {
	title: string;
	sourceId: string;
	sourceName: string;
}

const ACTIVE_SOURCE_SQL = "COALESCE(sources.deletion_status, 'active') NOT IN ('soft_deleted', 'purging', 'purged')";

/** Resolves display names for entity ids. Ids the principal may not read are absent from the map. */
export async function loadEntityNames(
	pool: pg.Pool,
	entityIds: string[],
	maxSensitivityLevel: SensitivityLevel | undefined,
): Promise<Map<string, string>> {
	const ids = [...new Set(entityIds)];
	if (ids.length === 0) {
		return new Map();
	}
	const allowed = allowedSensitivity(maxSensitivityLevel);
	const result = await pool.query<{ id: string; name: string }>(
		`SELECT id, name FROM entities WHERE id = ANY($1::uuid[])${allowed ? ' AND sensitivity_level = ANY($2)' : ''}`,
		allowed ? [ids, allowed] : [ids],
	);
	return new Map(result.rows.map((row) => [row.id, row.name]));
}

/** Resolves story titles and their source. Stories the principal may not read are absent from the map. */
export async function loadStoryReferences(
	pool: pg.Pool,
	storyIds: (string | null)[],
	maxSensitivityLevel: SensitivityLevel | undefined,
): Promise<Map<string, StoryReference>> {
	const ids = [...new Set(storyIds.filter((id): id is string => id !== null))];
	if (ids.length === 0) {
		return new Map();
	}
	const allowed = allowedSensitivity(maxSensitivityLevel);
	const result = await pool.query<{ id: string; title: string; source_id: string; filename: string }>(
		`
			SELECT stories.id, stories.title, stories.source_id, sources.filename
			FROM stories
			JOIN sources ON sources.id = stories.source_id
			WHERE stories.id = ANY($1::uuid[])
				AND ${ACTIVE_SOURCE_SQL}
				${allowed ? 'AND stories.sensitivity_level = ANY($2) AND sources.sensitivity_level = ANY($2)' : ''}
		`,
		allowed ? [ids, allowed] : [ids],
	);
	return new Map(
		result.rows.map((row) => [row.id, { title: row.title, sourceId: row.source_id, sourceName: row.filename }]),
	);
}

export function toEntityReferences(ids: string[], names: Map<string, string>): EntityReference[] {
	return ids.map((id) => ({ id, name: names.get(id) ?? null }));
}
