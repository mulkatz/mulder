import { z } from 'zod';

export const TaxonomyStatusSchema = z.enum(['auto', 'confirmed', 'rejected']);

export const TaxonomyListQuerySchema = z.object({
	entity_type: z.string().trim().min(1).max(120).optional(),
	status: TaxonomyStatusSchema.optional(),
	limit: z.coerce.number().int().min(1).max(200).optional().default(100),
	offset: z.coerce.number().int().min(0).optional().default(0),
});

export const TaxonomyBootstrapAcceptedResponseSchema = z.object({
	data: z.object({ job_id: z.string().uuid() }),
	links: z.object({ status: z.string() }),
});

export type TaxonomyBootstrapAcceptedResponse = z.infer<typeof TaxonomyBootstrapAcceptedResponseSchema>;

export const TaxonomyExportQuerySchema = z.object({
	entity_type: z.string().trim().min(1).max(120).optional(),
});

export const TaxonomyEntrySchema = z.object({
	id: z.string().uuid(),
	canonical_name: z.string(),
	entity_type: z.string(),
	category: z.string().nullable(),
	status: TaxonomyStatusSchema,
	aliases: z.array(z.string()),
	created_at: z.string(),
	updated_at: z.string(),
});

export const TaxonomyListResponseSchema = z.object({
	data: z.array(TaxonomyEntrySchema),
	meta: z.object({
		count: z.number().int().nonnegative(),
		limit: z.number().int().positive(),
		offset: z.number().int().nonnegative(),
	}),
});

export const TaxonomyEntryParamsSchema = z.object({ entryId: z.string().uuid() });

export const PatchTaxonomyEntryRequestSchema = z
	.object({
		canonical_name: z.string().trim().min(1).max(500),
		category: z.string().trim().min(1).max(200).nullable(),
		status: TaxonomyStatusSchema,
		aliases: z.array(z.string().trim().min(1).max(500)).max(1000),
	})
	.partial()
	.strict()
	.refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const TaxonomyEntryDetailResponseSchema = z.object({ data: TaxonomyEntrySchema });

export const TaxonomyImportRequestSchema = z
	.object({
		yaml: z.string().max(5_000_000),
		dry_run: z.boolean(),
	})
	.strict();

export const TaxonomyImportResponseSchema = z.object({
	data: z.object({
		created: z.number().int().nonnegative(),
		updated: z.number().int().nonnegative(),
		deleted: z.number().int().nonnegative(),
		unchanged: z.number().int().nonnegative(),
		changes: z.array(
			z.object({
				action: z.enum(['created', 'updated', 'deleted']),
				entity_type: z.string(),
				canonical_name: z.string(),
				details: z.string().nullable(),
			}),
		),
		warnings: z.array(z.string()),
	}),
});

export type PatchTaxonomyEntryRequest = z.infer<typeof PatchTaxonomyEntryRequestSchema>;
export type TaxonomyEntryDetailResponse = z.infer<typeof TaxonomyEntryDetailResponseSchema>;
export type TaxonomyImportRequest = z.infer<typeof TaxonomyImportRequestSchema>;
export type TaxonomyImportResponse = z.infer<typeof TaxonomyImportResponseSchema>;
export type TaxonomyListQuery = z.infer<typeof TaxonomyListQuerySchema>;
export type TaxonomyExportQuery = z.infer<typeof TaxonomyExportQuerySchema>;
export type TaxonomyEntryResponse = z.infer<typeof TaxonomyEntrySchema>;
export type TaxonomyListResponse = z.infer<typeof TaxonomyListResponseSchema>;
