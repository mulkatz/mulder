import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/DataTable';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { useIsOperator } from '@/features/auth/roles';
import { useCollections, useCreateCollection, usePatchCollection } from '@/features/collections/useCollections';
import type { CollectionRecord, CollectionVisibility } from '@/lib/api-types';
import { formatDate } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;
const VISIBILITIES: CollectionVisibility[] = ['private', 'team', 'public'];

function CollectionForm({ collection, onSaved }: { collection?: CollectionRecord; onSaved: () => void }) {
	const { t } = useTranslation();
	const [name, setName] = useState(collection?.name ?? '');
	const [description, setDescription] = useState(collection?.description ?? '');
	const [tags, setTags] = useState(collection?.tags.join(', ') ?? '');
	const [visibility, setVisibility] = useState<CollectionVisibility>(collection?.visibility ?? 'private');
	const create = useCreateCollection();
	const patch = usePatchCollection(collection?.collection_id);
	const mutation = collection ? patch : create;

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		mutation.mutate(
			{
				description: description.trim(),
				name: name.trim(),
				tags: tags
					.split(',')
					.map((tag) => tag.trim())
					.filter(Boolean),
				visibility,
			},
			{ onSuccess: onSaved },
		);
	}

	return (
		<InspectorPanel title={collection ? t('collections.edit') : t('collections.create')}>
			<form className="space-y-3 text-sm" onSubmit={handleSubmit}>
				<label className="block">
					<span className="text-text-muted">{t('collections.name')}</span>
					<input
						className="field mt-1 h-9 w-full px-3 text-text"
						onChange={(event) => setName(event.target.value)}
						required
						value={name}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('collections.descriptionLabel')}</span>
					<textarea
						className="field mt-1 min-h-20 w-full px-3 py-2 text-text"
						onChange={(event) => setDescription(event.target.value)}
						value={description}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('collections.tags')}</span>
					<input
						className="field mt-1 h-9 w-full px-3 text-text"
						onChange={(event) => setTags(event.target.value)}
						value={tags}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('collections.visibility')}</span>
					<select
						className="field mt-1 w-full px-3 py-2 text-text"
						onChange={(event) => setVisibility(VISIBILITIES.find((value) => value === event.target.value) ?? 'private')}
						value={visibility}
					>
						{VISIBILITIES.map((value) => (
							<option key={value} value={value}>
								{t(`collections.visibilities.${value}`)}
							</option>
						))}
					</select>
				</label>
				<div className="flex gap-2">
					<button
						className="inline-flex h-9 items-center rounded-md bg-accent px-3 font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
						disabled={!name.trim() || mutation.isPending}
						type="submit"
					>
						{t('collections.save')}
					</button>
					{collection ? (
						<button
							className="inline-flex h-9 items-center rounded-md border border-border px-3 text-text hover:bg-field"
							onClick={onSaved}
							type="button"
						>
							{t('common.cancel')}
						</button>
					) : null}
				</div>
				{mutation.error ? (
					<StateNotice title={t('collections.saveFailed')} tone="error">
						{getErrorMessage(mutation.error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
			</form>
		</InspectorPanel>
	);
}

export function CollectionsPage() {
	const { t, i18n } = useTranslation();
	const isOperator = useIsOperator();
	const filters = useUrlFilters();
	const [selected, setSelected] = useState<CollectionRecord>();
	const [formVersion, setFormVersion] = useState(0);
	const collectionsQuery = useCollections({ limit: PAGE_SIZE, offset: filters.offset });

	return (
		<>
			<PageHeader
				description={t('collections.description')}
				eyebrow={t('navigation.sources')}
				title={t('navigation.collections')}
			/>
			<div className={`grid gap-4 p-4 sm:p-6 ${isOperator ? 'xl:grid-cols-[minmax(0,1fr)_360px]' : ''}`}>
				<section className="panel min-w-0 self-start overflow-hidden">
					<QueryNotice query={collectionsQuery} />
					{collectionsQuery.data ? (
						<DataTable
							columns={[
								{
									key: 'name',
									header: t('collections.name'),
									render: (collection) => (
										<>
											<p className="font-medium">{collection.name}</p>
											<p className="mt-0.5 line-clamp-1 text-xs text-text-subtle">{collection.description}</p>
										</>
									),
								},
								{
									key: 'documents',
									header: t('collections.documents'),
									render: (collection) => collection.document_count,
								},
								{
									key: 'visibility',
									header: t('collections.visibility'),
									render: (collection) => t(`collections.visibilities.${collection.visibility}`),
								},
								{
									key: 'updated',
									header: t('collections.updated'),
									render: (collection) => formatDate(collection.updated_at, i18n.language),
								},
							]}
							emptyMessage={t('collections.empty')}
							getRowKey={(collection) => collection.collection_id}
							minWidth={560}
							onRowClick={isOperator ? setSelected : undefined}
							rows={collectionsQuery.data.data}
							selectedKey={selected?.collection_id}
						/>
					) : null}
					<Pagination meta={collectionsQuery.data?.meta} onChange={filters.setOffset} />
				</section>
				{isOperator ? (
					<CollectionForm
						collection={selected}
						key={selected?.collection_id ?? `new-${formVersion}`}
						onSaved={() => {
							setSelected(undefined);
							setFormVersion((version) => version + 1);
						}}
					/>
				) : null}
			</div>
		</>
	);
}
