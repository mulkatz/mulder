import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/FilterSelect';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { Toolbar } from '@/components/Toolbar';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import { useDownloadTaxonomy, useTaxonomyEntries } from '@/features/taxonomy/useTaxonomy';
import type { TaxonomyStatus } from '@/lib/api-types';
import { humanizeIdentifier } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 50;
const STATUSES: TaxonomyStatus[] = ['auto', 'confirmed', 'rejected'];

export function TaxonomyPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const entityType = filters.get('type');
	const status = STATUSES.find((value) => value === filters.get('status'));
	const entityTypes = useRuntimeConfig().data?.data.entity_types ?? [];
	const taxonomyQuery = useTaxonomyEntries({ entityType, limit: PAGE_SIZE, offset: filters.offset, status });
	const download = useDownloadTaxonomy();

	return (
		<>
			<PageHeader
				actions={
					<button
						className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:opacity-50"
						disabled={download.isPending}
						onClick={() => download.mutate(entityType)}
						type="button"
					>
						<Download className="size-4" />
						{t('taxonomy.export')}
					</button>
				}
				description={t('taxonomy.description')}
				eyebrow={t('navigation.knowledgeBase')}
				title={t('navigation.taxonomy')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				{download.error ? (
					<StateNotice title={t('taxonomy.exportFailed')} tone="error">
						{getErrorMessage(download.error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
				<section className="panel overflow-hidden">
					<Toolbar>
						<FilterSelect
							label={t('common.type')}
							onChange={(value) => filters.update({ type: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...entityTypes.map((value) => ({ label: humanizeIdentifier(value), value })),
							]}
							value={entityType ?? ''}
						/>
						<FilterSelect
							label={t('common.status')}
							onChange={(value) => filters.update({ status: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...STATUSES.map((value) => ({ label: t(`taxonomy.statuses.${value}`), value })),
							]}
							value={status ?? ''}
						/>
					</Toolbar>
					<QueryNotice query={taxonomyQuery} />
					{taxonomyQuery.data ? (
						<DataTable
							columns={[
								{
									key: 'name',
									header: t('taxonomy.canonicalName'),
									render: (entry) => <span className="font-medium">{entry.canonical_name}</span>,
								},
								{ key: 'type', header: t('common.type'), render: (entry) => humanizeIdentifier(entry.entity_type) },
								{ key: 'category', header: t('taxonomy.category'), render: (entry) => entry.category ?? '—' },
								{
									key: 'aliases',
									header: t('entities.aliases'),
									render: (entry) => <span className="text-text-muted">{entry.aliases.join(', ') || '—'}</span>,
								},
								{
									key: 'status',
									header: t('common.status'),
									render: (entry) => t(`taxonomy.statuses.${entry.status}`),
								},
							]}
							emptyMessage={t('taxonomy.empty')}
							getRowKey={(entry) => entry.id}
							rows={taxonomyQuery.data.data}
						/>
					) : null}
					<Pagination meta={taxonomyQuery.data?.meta} onChange={filters.setOffset} />
				</section>
			</div>
		</>
	);
}
