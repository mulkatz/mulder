import { performance } from 'node:perf_hooks';
import {
	type AccessPrincipal,
	type CorroborationPresentationContext,
	countEntities,
	countProcessedSources,
	createChildLogger,
	createEntityAlias,
	createLogger,
	DATABASE_ERROR_CODES,
	DatabaseError,
	deleteEntityAlias,
	type Entity,
	type EntityAlias,
	type EntityEdge,
	type EntityFilter,
	findAliasesByEntityId,
	findAllEntities,
	findEdgesByEntityId,
	findEntitiesByCanonicalId,
	findEntityById,
	findStoriesByEntityId,
	getQueryPool,
	type Logger,
	loadConfig,
	type MergeEntitiesResult,
	type MulderConfig,
	MulderError,
	mergeEntities as mergeEntitiesRepository,
	presentCorroborationScore,
	resolveAccessPolicy,
} from '@mulder/core';
import type pg from 'pg';
import type { AuthPrincipal } from '../middleware/auth.js';
import type {
	EntityAliasDetailResponse,
	EntityAliasResponse,
	EntityDetailResponse,
	EntityEdgeResponse,
	EntityEdgesResponse,
	EntityListQuery,
	EntityListResponse,
	EntityMergeResponse,
	EntityResponse,
	EntityStoryResponse,
} from '../routes/entities.schemas.js';
import { assertOperatorPrincipal } from './api-runtime.js';
import { loadEntityNames } from './reference-labels.js';

type CoreEntity = Entity;
type CoreEntityAlias = EntityAlias;
type CoreEntityEdge = EntityEdge;

interface EntityContext {
	config: MulderConfig;
	pool: pg.Pool;
}

interface RouteAccessOptions {
	authPrincipal?: AuthPrincipal;
}

let cachedContext: EntityContext | null = null;
let cachedConfigPath: string | null = null;

function resolveConfigPath(): string {
	return process.env.MULDER_CONFIG ?? 'mulder.config.yaml';
}

function resolveContext(): EntityContext {
	const configPath = resolveConfigPath();
	if (cachedContext && cachedConfigPath === configPath) {
		return cachedContext;
	}

	const config = loadConfig(configPath);
	if (!config.gcp?.cloud_sql) {
		throw new DatabaseError(
			'GCP cloud_sql configuration is required for entity routes',
			DATABASE_ERROR_CODES.DB_CONNECTION_FAILED,
			{
				context: {
					configPath,
				},
			},
		);
	}

	cachedContext = {
		config,
		pool: getQueryPool(config.gcp.cloud_sql),
	};
	cachedConfigPath = configPath;

	return cachedContext;
}

function mapAuthPrincipal(principal: AuthPrincipal | undefined): AccessPrincipal {
	if (!principal) {
		return { kind: 'service' };
	}
	if (principal.type === 'api_key') {
		return { kind: 'api_key' };
	}
	return {
		kind: 'browser_session',
		browserRole: principal.role,
	};
}

function resolveReadMaxSensitivity(config: MulderConfig, authPrincipal: AuthPrincipal | undefined) {
	const policy = resolveAccessPolicy(config, mapAuthPrincipal(authPrincipal));
	if (!policy.permissions.includes('read') && !policy.permissions.includes('admin')) {
		throw new MulderError('The current principal cannot read entities', 'AUTH_FORBIDDEN', {
			context: { principal_kind: policy.principalKind },
		});
	}
	return policy.enabled ? policy.maxSensitivityLevel : undefined;
}

function mapEntity(entity: CoreEntity, corroborationContext: CorroborationPresentationContext): EntityResponse {
	const corroboration = presentCorroborationScore(entity.corroborationScore, corroborationContext);
	return {
		id: entity.id,
		canonical_id: entity.canonicalId,
		name: entity.name,
		type: entity.type,
		taxonomy_status: entity.taxonomyStatus,
		taxonomy_id: entity.taxonomyId,
		corroboration_score: corroboration.score,
		corroboration_status: corroboration.status,
		source_count: entity.sourceCount,
		attributes: entity.attributes ?? {},
		created_at: entity.createdAt.toISOString(),
		updated_at: entity.updatedAt.toISOString(),
	};
}

async function loadCorroborationContext(
	pool: pg.Pool,
	config: MulderConfig,
): Promise<CorroborationPresentationContext> {
	return {
		corpusSize: await countProcessedSources(pool),
		threshold: config.thresholds.corroboration_meaningful,
	};
}

function mapAlias(alias: CoreEntityAlias): EntityAliasResponse {
	return {
		id: alias.id,
		entity_id: alias.entityId,
		alias: alias.alias,
		source: alias.source,
	};
}

function mapStory(story: Awaited<ReturnType<typeof findStoriesByEntityId>>[number]): EntityStoryResponse {
	return {
		id: story.id,
		source_id: story.sourceId,
		title: story.title,
		status: story.status,
		confidence: story.confidence,
		mention_count: story.mentionCount,
	};
}

function mapEdge(edge: CoreEntityEdge, names: Map<string, string>): EntityEdgeResponse {
	return {
		id: edge.id,
		source_entity_id: edge.sourceEntityId,
		source_entity_name: names.get(edge.sourceEntityId) ?? null,
		target_entity_id: edge.targetEntityId,
		target_entity_name: names.get(edge.targetEntityId) ?? null,
		relationship: edge.relationship,
		edge_type: edge.edgeType,
		confidence: edge.confidence,
		story_id: edge.storyId,
		attributes: edge.attributes ?? {},
	};
}

async function requireEntityById(
	pool: pg.Pool,
	id: string,
	maxSensitivityLevel?: CoreEntity['sensitivityLevel'],
): Promise<CoreEntity> {
	const entity = await findEntityById(pool, id, { maxSensitivityLevel });
	if (!entity) {
		throw new DatabaseError(`Entity not found: ${id}`, DATABASE_ERROR_CODES.DB_NOT_FOUND, {
			context: { id },
		});
	}

	return entity;
}

function createRouteLogger(rootLogger: Logger, metadata: Record<string, string | number | null | undefined>) {
	return createChildLogger(rootLogger, {
		module: 'api',
		route: 'entities',
		...metadata,
	});
}

export async function listEntities(
	input: EntityListQuery,
	logger?: Logger,
	options?: RouteAccessOptions,
): Promise<EntityListResponse> {
	const rootLogger = logger ?? createLogger();
	const { config, pool } = resolveContext();
	const requestLogger = createRouteLogger(rootLogger, {
		action: 'list',
		type: input.type ?? null,
		search: input.search ?? null,
		taxonomy_status: input.taxonomy_status ?? null,
		limit: input.limit,
		offset: input.offset,
	});
	const startedAt = performance.now();
	const maxSensitivityLevel = resolveReadMaxSensitivity(config, options?.authPrincipal);

	const filter: EntityFilter = {
		type: input.type,
		search: input.search,
		taxonomyStatus: input.taxonomy_status,
		limit: input.limit,
		offset: input.offset,
		maxSensitivityLevel,
	};

	const [count, entities, corroborationContext] = await Promise.all([
		countEntities(pool, filter),
		findAllEntities(pool, filter),
		loadCorroborationContext(pool, config),
	]);
	const response: EntityListResponse = {
		data: entities.map((entity) => mapEntity(entity, corroborationContext)),
		meta: {
			count,
			limit: input.limit,
			offset: input.offset,
		},
	};

	requestLogger.info(
		{
			count,
			result_count: response.data.length,
			duration_ms: Math.round(performance.now() - startedAt),
		},
		'entity list request completed',
	);

	return response;
}

export async function getEntityDetail(
	id: string,
	logger?: Logger,
	options?: RouteAccessOptions,
): Promise<EntityDetailResponse> {
	const rootLogger = logger ?? createLogger();
	const { config, pool } = resolveContext();
	const requestLogger = createRouteLogger(rootLogger, {
		action: 'detail',
		entity_id: id,
	});
	const startedAt = performance.now();
	const maxSensitivityLevel = resolveReadMaxSensitivity(config, options?.authPrincipal);

	const entity = await requireEntityById(pool, id, maxSensitivityLevel);
	const [aliases, stories, mergedEntities, corroborationContext] = await Promise.all([
		findAliasesByEntityId(pool, id, { maxSensitivityLevel }),
		findStoriesByEntityId(pool, id, { maxSensitivityLevel }),
		findEntitiesByCanonicalId(pool, id, { maxSensitivityLevel }),
		loadCorroborationContext(pool, config),
	]);

	const response: EntityDetailResponse = {
		data: {
			entity: mapEntity(entity, corroborationContext),
			aliases: aliases.map(mapAlias),
			stories: stories.map(mapStory),
			merged_entities: mergedEntities.map((merged) => mapEntity(merged, corroborationContext)),
		},
	};

	requestLogger.info(
		{
			alias_count: response.data.aliases.length,
			story_count: response.data.stories.length,
			merged_count: response.data.merged_entities.length,
			duration_ms: Math.round(performance.now() - startedAt),
		},
		'entity detail request completed',
	);

	return response;
}

export async function getEntityEdges(
	id: string,
	logger?: Logger,
	options?: RouteAccessOptions,
): Promise<EntityEdgesResponse> {
	const rootLogger = logger ?? createLogger();
	const { config, pool } = resolveContext();
	const requestLogger = createRouteLogger(rootLogger, {
		action: 'edges',
		entity_id: id,
	});
	const startedAt = performance.now();
	const maxSensitivityLevel = resolveReadMaxSensitivity(config, options?.authPrincipal);

	await requireEntityById(pool, id, maxSensitivityLevel);
	const edges = await findEdgesByEntityId(pool, id, { maxSensitivityLevel });
	const names = await loadEntityNames(
		pool,
		edges.flatMap((edge) => [edge.sourceEntityId, edge.targetEntityId]),
		maxSensitivityLevel,
	);
	const response: EntityEdgesResponse = {
		data: edges.map((edge) => mapEdge(edge, names)),
	};

	requestLogger.info(
		{
			result_count: response.data.length,
			duration_ms: Math.round(performance.now() - startedAt),
		},
		'entity edges request completed',
	);

	return response;
}

export async function addEntityAlias(
	entityId: string,
	alias: string,
	options?: RouteAccessOptions,
): Promise<EntityAliasDetailResponse> {
	assertOperatorPrincipal(options?.authPrincipal, 'entity curation');
	const { pool } = resolveContext();
	const entity = await requireEntityById(pool, entityId);
	const existing = await findAliasesByEntityId(pool, entityId, { includeDeleted: true });
	// The upsert would overwrite the sensitivity of an existing alias.
	if (existing.some((item) => item.alias === alias)) {
		throw new MulderError(`Alias already exists: ${alias}`, 'ENTITY_ALIAS_CONFLICT', { context: { id: entityId } });
	}
	const created = await createEntityAlias(pool, {
		entityId,
		alias,
		source: 'manual',
		sensitivityLevel: entity.sensitivityLevel,
	});
	return { data: mapAlias(created) };
}

export async function removeEntityAlias(
	entityId: string,
	aliasId: string,
	options?: RouteAccessOptions,
): Promise<EntityAliasDetailResponse> {
	assertOperatorPrincipal(options?.authPrincipal, 'entity curation');
	const { pool } = resolveContext();
	const alias = (await findAliasesByEntityId(pool, entityId)).find((item) => item.id === aliasId);
	if (!alias || !(await deleteEntityAlias(pool, aliasId))) {
		throw new DatabaseError(`Alias not found: ${aliasId}`, DATABASE_ERROR_CODES.DB_NOT_FOUND, {
			context: { id: aliasId },
		});
	}
	return { data: mapAlias(alias) };
}

export async function mergeEntities(
	targetId: string,
	sourceId: string,
	logger?: Logger,
	options?: RouteAccessOptions,
): Promise<EntityMergeResponse> {
	const rootLogger = logger ?? createLogger();
	const { pool } = resolveContext();
	assertOperatorPrincipal(options?.authPrincipal, 'entity curation');
	const requestLogger = createRouteLogger(rootLogger, {
		action: 'merge',
		target_id: targetId,
		source_id: sourceId,
	});
	const startedAt = performance.now();

	if (targetId === sourceId) {
		throw new MulderError('Cannot merge an entity into itself', 'VALIDATION_ERROR', {
			context: {
				target_id: targetId,
				source_id: sourceId,
			},
		});
	}

	const [target, source] = await Promise.all([requireEntityById(pool, targetId), requireEntityById(pool, sourceId)]);

	if (target.canonicalId !== null || source.canonicalId !== null) {
		throw new MulderError('One or both entities are already merged', 'VALIDATION_ERROR', {
			context: {
				target_id: targetId,
				source_id: sourceId,
				target_canonical_id: target.canonicalId,
				source_canonical_id: source.canonicalId,
			},
		});
	}

	const result: MergeEntitiesResult = await mergeEntitiesRepository(pool, targetId, sourceId);
	const response: EntityMergeResponse = {
		data: {
			target: {
				id: result.target.id,
			},
			merged: {
				id: result.merged.id,
				canonical_id: result.merged.canonicalId ?? targetId,
			},
			edges_reassigned: result.edgesReassigned,
			stories_reassigned: result.storiesReassigned,
			aliases_copied: result.aliasesCopied,
		},
	};

	requestLogger.info(
		{
			edges_reassigned: response.data.edges_reassigned,
			stories_reassigned: response.data.stories_reassigned,
			aliases_copied: response.data.aliases_copied,
			duration_ms: Math.round(performance.now() - startedAt),
		},
		'entity merge request completed',
	);

	return response;
}

export function resetEntityContextForTests(): void {
	cachedContext = null;
	cachedConfigPath = null;
}
