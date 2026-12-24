import type { TFunction } from 'i18next';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { type DataColumn, DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/FilterSelect';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink } from '@/components/ReferenceLinks';
import { SearchInput } from '@/components/SearchInput';
import { Toolbar } from '@/components/Toolbar';
import { useEntities } from '@/features/entities/useEntities';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import type { EntityRecord } from '@/lib/api-types';
import { formatPercent, humanizeIdentifier } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;
const CURATION_STATUSES = ['auto', 'curated', 'merged'] as const;

function getColumns(t: TFunction): DataColumn<EntityRecord>[] {
	return [
		{
			key: 'name',
			header: t('entities.name'),
			render: (entity) => <EntityLink id={entity.id} name={entity.name} />,
		},
		{ key: 'type', header: t('common.type'), render: (entity) => humanizeIdentifier(entity.type) },
		{
			key: 'curation',
			header: t('entities.curation'),
			render: (entity) => t(`entities.curationStatus.${entity.taxonomy_status}`),
		},
		{ key: 'sources', header: t('entities.sources'), render: (entity) => entity.source_count },
		{
			key: 'corroboration',
			header: t('entities.corroboration'),
			render: (entity) => formatPercent(entity.corroboration_score),
		},
	];
}

export function EntitiesPage() {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const filters = useUrlFilters();
	const search = filters.get('q') ?? '';
	const type = filters.get('type');
	const taxonomyStatus = CURATION_STATUSES.find((value) => value === filters.get('status'));
	const [draft, setDraft] = useState(search);
	const entityTypes = useRuntimeConfig().data?.data.entity_types ?? [];
	const entitiesQuery = useEntities({
		limit: PAGE_SIZE,
		offset: filters.offset,
		search: search || undefined,
		taxonomyStatus,
		type,
	});
	const columns = useMemo(() => getColumns(t), [t]);

	useEffect(() => setDraft(search), [search]);

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		filters.update({ q: draft.trim() });
	}

	return (
		<>
			<PageHeader
				description={t('entities.description')}
				eyebrow={t('navigation.knowledgeBase')}
				title={t('navigation.entities')}
			/>
			<div className="p-4 sm:p-6">
				<section className="panel overflow-hidden">
					<Toolbar>
						<form className="w-full sm:w-72" onSubmit={handleSubmit}>
							<SearchInput
								aria-label={t('entities.searchPlaceholder')}
								onChange={(event) => setDraft(event.target.value)}
								placeholder={t('entities.searchPlaceholder')}
								value={draft}
							/>
						</form>
						<FilterSelect
							label={t('common.type')}
							onChange={(value) => filters.update({ type: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...entityTypes.map((value) => ({ label: humanizeIdentifier(value), value })),
							]}
							value={type ?? ''}
						/>
						<FilterSelect
							label={t('entities.curation')}
							onChange={(value) => filters.update({ status: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...CURATION_STATUSES.map((value) => ({ label: t(`entities.curationStatus.${value}`), value })),
							]}
							value={taxonomyStatus ?? ''}
						/>
					</Toolbar>
					<QueryNotice query={entitiesQuery} />
					{entitiesQuery.data ? (
						<DataTable
							columns={columns}
							emptyMessage={t('entities.empty')}
							getRowKey={(entity) => entity.id}
							onRowClick={(entity) => navigate(`/entities/${entity.id}`)}
							rows={entitiesQuery.data.data}
						/>
					) : null}
					<Pagination meta={entitiesQuery.data?.meta} onChange={filters.setOffset} />
				</section>
			</div>
		</>
	);
}
