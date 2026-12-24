import { z } from 'zod';

const TableFormatSchema = z.enum(['json', 'csv', 'markdown']).default('json');

export const GraphExportQuerySchema = z
	.object({
		format: z.enum(['json', 'csv', 'graphml', 'cypher']).default('json'),
		type: z.string().min(1).optional(),
		edge_type: z
			.enum([
				'RELATIONSHIP',
				'DUPLICATE_OF',
				'POTENTIAL_CONTRADICTION',
				'CONFIRMED_CONTRADICTION',
				'DISMISSED_CONTRADICTION',
			])
			.optional(),
	})
	.strict();

export const StoryExportQuerySchema = z
	.object({
		format: TableFormatSchema,
		source_id: z.string().uuid().optional(),
		status: z.enum(['segmented', 'enriched', 'embedded', 'graphed', 'analyzed']).optional(),
	})
	.strict();

export const EvidenceExportQuerySchema = z.object({ format: TableFormatSchema }).strict();
