import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/DataTable';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { PurgeSource } from '@/components/PurgeSource';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { useIsOperator } from '@/features/auth/roles';
import { useDeletedSources, useRestoreDocument } from '@/features/documents/useDocumentActions';
import type { DeletedSourceRecord } from '@/lib/api-types';
import { formatDate } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;

function DeletedSourcePanel({ source }: { source: DeletedSourceRecord }) {
	const { t, i18n } = useTranslation();
	const restore = useRestoreDocument(source.source_id);

	return (
		<InspectorPanel title={source.filename}>
			<p className="text-sm text-text-muted">{source.reason}</p>
			{source.can_restore ? (
				<button
					className="mt-3 inline-flex h-9 items-center rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-field disabled:opacity-50"
					disabled={restore.isPending}
					onClick={() => restore.mutate()}
					type="button"
				>
					{t('reader.restoreSource')}
				</button>
			) : (
				<p className="mt-3 text-sm text-text-subtle">
					{t('deletedSources.expired', { date: formatDate(source.undo_deadline, i18n.language) })}
				</p>
			)}
			{restore.error ? (
				<StateNotice title={t('deletedSources.restoreFailed')} tone="error">
					{getErrorMessage(restore.error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
			<div>
				<PurgeSource sourceId={source.source_id} />
			</div>
		</InspectorPanel>
	);
}

export function DeletedSourcesPage() {
	const { t, i18n } = useTranslation();
	const isOperator = useIsOperator();
	const filters = useUrlFilters();
	const [selectedId, setSelectedId] = useState<string>();
	const query = useDeletedSources({ enabled: isOperator, limit: PAGE_SIZE, offset: filters.offset });
	const sources = query.data?.data ?? [];
	const selected = sources.find((source) => source.id === selectedId) ?? sources[0];

	return (
		<>
			<PageHeader
				description={t('deletedSources.description')}
				eyebrow={t('navigation.sources')}
				title={t('deletedSources.title')}
			/>
			<div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_360px]">
				<section className="panel min-w-0 self-start overflow-hidden">
					{isOperator ? <QueryNotice query={query} /> : <StateNotice title={t('deletedSources.restricted')} />}
					{query.data ? (
						<DataTable
							columns={[
								{ key: 'source', header: t('sources.tableSource'), render: (source) => source.filename },
								{
									key: 'deleted',
									header: t('deletedSources.deletedAt'),
									render: (source) => formatDate(source.deleted_at, i18n.language),
								},
								{
									key: 'deadline',
									header: t('deletedSources.restorableUntil'),
									render: (source) => formatDate(source.undo_deadline, i18n.language),
								},
							]}
							emptyMessage={t('deletedSources.empty')}
							getRowKey={(source) => source.id}
							minWidth={480}
							onRowClick={(source) => setSelectedId(source.id)}
							rows={sources}
							selectedKey={selected?.id}
						/>
					) : null}
					<Pagination meta={query.data?.meta} onChange={filters.setOffset} />
				</section>
				{selected ? <DeletedSourcePanel key={selected.id} source={selected} /> : null}
			</div>
		</>
	);
}
