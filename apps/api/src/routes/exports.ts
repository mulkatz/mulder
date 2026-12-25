import type { Context } from 'hono';
import { renderEvidenceExport, renderGraphExport, renderStoryExport } from '../lib/exports.js';
import { EvidenceExportQuerySchema, GraphExportQuerySchema, StoryExportQuerySchema } from './exports.schemas.js';
import { type ApiApp, AUTH_SECURITY, COMMON_ERROR_RESPONSES, registerOpenApiRoute, textResponse } from './openapi.js';

const CONTENT_TYPES = {
	json: 'application/json; charset=utf-8',
	csv: 'text/csv; charset=utf-8',
	markdown: 'text/markdown; charset=utf-8',
	graphml: 'application/xml; charset=utf-8',
	cypher: 'text/plain; charset=utf-8',
};

function readRouteOptions(c: Context) {
	return { authPrincipal: c.get('authPrincipal'), logger: c.get('requestContext')?.logger };
}

export function registerExportRoutes(app: ApiApp): void {
	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/exports/graph',
			operationId: 'exportGraph',
			tags: ['Exports'],
			security: AUTH_SECURITY,
			request: { query: GraphExportQuerySchema },
			responses: {
				200: textResponse('text/plain', 'Export in the requested format'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = GraphExportQuerySchema.parse(c.req.query());
			return c.text(await renderGraphExport(query, readRouteOptions(c)), 200, {
				'Content-Type': CONTENT_TYPES[query.format],
			});
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/exports/stories',
			operationId: 'exportStories',
			tags: ['Exports'],
			security: AUTH_SECURITY,
			request: { query: StoryExportQuerySchema },
			responses: {
				200: textResponse('text/plain', 'Export in the requested format'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = StoryExportQuerySchema.parse(c.req.query());
			return c.text(await renderStoryExport(query, readRouteOptions(c)), 200, {
				'Content-Type': CONTENT_TYPES[query.format],
			});
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/exports/evidence',
			operationId: 'exportEvidence',
			tags: ['Exports'],
			security: AUTH_SECURITY,
			request: { query: EvidenceExportQuerySchema },
			responses: {
				200: textResponse('text/plain', 'Export in the requested format'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = EvidenceExportQuerySchema.parse(c.req.query());
			return c.text(await renderEvidenceExport(query, readRouteOptions(c)), 200, {
				'Content-Type': CONTENT_TYPES[query.format],
			});
		},
	);
}
