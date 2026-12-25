import { findGraphOverview } from '@mulder/core';
import { z } from 'zod';
import { resolveApiDataContext, resolveReadMaxSensitivity } from '../lib/api-runtime.js';
import { type ApiApp, AUTH_SECURITY, COMMON_ERROR_RESPONSES, jsonResponse, registerOpenApiRoute } from './openapi.js';

const GraphQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).default(50),
	type: z.string().min(1).optional(),
});

const GraphResponseSchema = z.object({
	data: z.object({
		nodes: z.array(
			z.object({
				id: z.string().uuid(),
				name: z.string(),
				type: z.string(),
				connections: z.number().int().positive(),
			}),
		),
		edges: z.array(
			z.object({
				id: z.string().uuid(),
				source_entity_id: z.string().uuid(),
				target_entity_id: z.string().uuid(),
				relationship: z.string(),
				edge_type: z.enum(['RELATIONSHIP', 'POTENTIAL_CONTRADICTION', 'CONFIRMED_CONTRADICTION']),
			}),
		),
	}),
});

export function registerKnowledgeMapRoutes(app: ApiApp): void {
	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/graph',
			operationId: 'getGraphOverview',
			tags: ['Entities'],
			security: AUTH_SECURITY,
			request: { query: GraphQuerySchema },
			responses: {
				200: jsonResponse(GraphResponseSchema, 'Most connected entities and the links between them'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = GraphQuerySchema.parse(c.req.query());
			const { config, pool } = resolveApiDataContext('graph');
			const maxSensitivityLevel = resolveReadMaxSensitivity(config, c.get('authPrincipal'), 'entities');
			const { nodes, edges } = await findGraphOverview(pool, { ...query, maxSensitivityLevel });
			const response = GraphResponseSchema.parse({
				data: {
					nodes,
					edges: edges.map((edge) => ({
						id: edge.id,
						source_entity_id: edge.sourceEntityId,
						target_entity_id: edge.targetEntityId,
						relationship: edge.relationship,
						edge_type: edge.edgeType,
					})),
				},
			});
			return c.json(response, 200);
		},
	);
}
