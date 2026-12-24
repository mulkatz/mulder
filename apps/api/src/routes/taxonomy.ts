import { MulderError } from '@mulder/core';
import type { Context } from 'hono';
import {
	exportTaxonomyYaml,
	importTaxonomyYaml,
	listTaxonomyEntries,
	patchTaxonomyEntry,
	requestTaxonomyBootstrap,
} from '../lib/taxonomy.js';
import {
	type ApiApp,
	AUTH_SECURITY,
	COMMON_ERROR_RESPONSES,
	jsonRequestBody,
	jsonResponse,
	registerOpenApiRoute,
	textResponse,
} from './openapi.js';
import {
	PatchTaxonomyEntryRequestSchema,
	TaxonomyBootstrapAcceptedResponseSchema,
	TaxonomyEntryDetailResponseSchema,
	TaxonomyEntryParamsSchema,
	TaxonomyExportQuerySchema,
	TaxonomyImportRequestSchema,
	TaxonomyImportResponseSchema,
	TaxonomyListQuerySchema,
	TaxonomyListResponseSchema,
} from './taxonomy.schemas.js';

function readRouteOptions(c: Context) {
	return {
		authPrincipal: c.get('authPrincipal'),
		logger: c.get('requestContext')?.logger,
	};
}

function readListQuery(url: string): Record<string, string | undefined> {
	const searchParams = new URL(url).searchParams;
	return {
		entity_type: searchParams.get('entity_type') ?? undefined,
		status: searchParams.get('status') ?? undefined,
		limit: searchParams.get('limit') ?? undefined,
		offset: searchParams.get('offset') ?? undefined,
	};
}

function readExportQuery(url: string): Record<string, string | undefined> {
	const searchParams = new URL(url).searchParams;
	return {
		entity_type: searchParams.get('entity_type') ?? undefined,
	};
}

async function readJsonBody(c: Context): Promise<unknown> {
	try {
		return await c.req.json();
	} catch {
		throw new MulderError('Invalid request', 'VALIDATION_ERROR');
	}
}

export function registerTaxonomyRoutes(app: ApiApp): void {
	registerOpenApiRoute(
		app,
		{
			method: 'patch',
			path: '/api/taxonomy/{entryId}',
			operationId: 'patchTaxonomyEntry',
			tags: ['Taxonomy'],
			security: AUTH_SECURITY,
			request: {
				params: TaxonomyEntryParamsSchema,
				body: jsonRequestBody(PatchTaxonomyEntryRequestSchema, 'Taxonomy entry changes'),
			},
			responses: {
				200: jsonResponse(TaxonomyEntryDetailResponseSchema, 'Updated taxonomy entry'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const { entryId } = TaxonomyEntryParamsSchema.parse({ entryId: c.req.param('entryId') });
			const input = PatchTaxonomyEntryRequestSchema.parse(await readJsonBody(c));
			const response = await patchTaxonomyEntry(entryId, input, readRouteOptions(c));
			TaxonomyEntryDetailResponseSchema.parse(response);
			return c.json(response, 200);
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'post',
			path: '/api/taxonomy/import',
			operationId: 'importTaxonomyYaml',
			tags: ['Taxonomy'],
			security: AUTH_SECURITY,
			request: {
				body: jsonRequestBody(TaxonomyImportRequestSchema, 'Curated taxonomy YAML'),
			},
			responses: {
				200: jsonResponse(TaxonomyImportResponseSchema, 'Changes, applied unless dry_run is set'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const input = TaxonomyImportRequestSchema.parse(await readJsonBody(c));
			const response = await importTaxonomyYaml(input, readRouteOptions(c));
			TaxonomyImportResponseSchema.parse(response);
			return c.json(response, 200);
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'post',
			path: '/api/taxonomy/bootstrap',
			operationId: 'requestTaxonomyBootstrap',
			tags: ['Taxonomy'],
			security: AUTH_SECURITY,
			responses: {
				202: jsonResponse(TaxonomyBootstrapAcceptedResponseSchema, 'Bootstrap queued or already in flight'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const response = await requestTaxonomyBootstrap(readRouteOptions(c));
			TaxonomyBootstrapAcceptedResponseSchema.parse(response);
			return c.json(response, 202);
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/taxonomy',
			operationId: 'listTaxonomyEntries',
			tags: ['Taxonomy'],
			security: AUTH_SECURITY,
			request: {
				query: TaxonomyListQuerySchema,
			},
			responses: {
				200: jsonResponse(TaxonomyListResponseSchema, 'Taxonomy entries'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = TaxonomyListQuerySchema.parse(readListQuery(c.req.url));
			const response = await listTaxonomyEntries(query, readRouteOptions(c));
			TaxonomyListResponseSchema.parse(response);
			return c.json(response, 200);
		},
	);

	registerOpenApiRoute(
		app,
		{
			method: 'get',
			path: '/api/taxonomy/export',
			operationId: 'exportTaxonomyYaml',
			tags: ['Taxonomy'],
			security: AUTH_SECURITY,
			request: {
				query: TaxonomyExportQuerySchema,
			},
			responses: {
				200: textResponse('application/yaml', 'Curated taxonomy YAML export'),
				...COMMON_ERROR_RESPONSES,
			},
		},
		async (c) => {
			const query = TaxonomyExportQuerySchema.parse(readExportQuery(c.req.url));
			const yaml = await exportTaxonomyYaml(query, readRouteOptions(c));
			return c.text(yaml, 200, {
				'Content-Type': 'application/yaml; charset=utf-8',
			});
		},
	);
}
