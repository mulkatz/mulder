import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { EntityAliasEditor } from '@/components/EntityAliasEditor';
import { InspectorPanel, InspectorSection } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink, StoryLink } from '@/components/ReferenceLinks';
import { SearchInput } from '@/components/SearchInput';
import { StateNotice } from '@/components/StateNotice';
import { useIsOperator } from '@/features/auth/roles';
import { useSimilarEntityLeads } from '@/features/discovery/useDiscovery';
import { useEntities, useEntity, useEntityEdges, useMergeEntity } from '@/features/entities/useEntities';
import type { EntityRecord } from '@/lib/api-types';
import { formatPercent, humanizeIdentifier } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';

function formatAttribute(value: unknown): string {
	return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}

function MergePanel({ entity }: { entity: EntityRecord }) {
	const { t } = useTranslation();
	const [draft, setDraft] = useState('');
	const [search, setSearch] = useState('');
	const [candidate, setCandidate] = useState<EntityRecord>();
	const candidatesQuery = useEntities({ limit: 10, search, type: entity.type }, search.length > 0);
	const merge = useMergeEntity(entity.id);
	const candidates = (candidatesQuery.data?.data ?? []).filter(
		(item) => item.id !== entity.id && item.canonical_id === null,
	);

	function handleSearch(event: FormEvent) {
		event.preventDefault();
		setCandidate(undefined);
		setSearch(draft.trim());
	}

	return (
		<InspectorPanel subtitle={t('entities.mergeHint')} title={t('entities.mergeTitle')}>
			<form onSubmit={handleSearch}>
				<SearchInput
					aria-label={t('entities.mergeSearch')}
					onChange={(event) => setDraft(event.target.value)}
					placeholder={t('entities.mergeSearch')}
					value={draft}
				/>
			</form>
			{search ? <QueryNotice query={candidatesQuery} /> : null}
			{candidatesQuery.data && candidates.length === 0 ? (
				<p className="mt-3 text-sm text-text-muted">{t('entities.mergeNoCandidates')}</p>
			) : null}
			<ul className="mt-3 space-y-2">
				{candidates.map((item) => (
					<li key={item.id}>
						<button
							aria-pressed={candidate?.id === item.id}
							className="w-full rounded-md border border-border bg-panel-raised px-3 py-2 text-left text-sm text-text transition-colors hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft"
							onClick={() => setCandidate(item)}
							type="button"
						>
							{item.name}
						</button>
					</li>
				))}
			</ul>
			{candidate ? (
				<div className="mt-4 space-y-3 rounded-md border border-warning/20 bg-warning-soft p-3 text-sm text-text">
					<p>{t('entities.mergeConfirm', { source: candidate.name, target: entity.name })}</p>
					<div className="flex gap-2">
						<button
							className="inline-flex h-9 items-center rounded-md bg-accent px-3 font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
							disabled={merge.isPending}
							onClick={() =>
								merge.mutate(candidate.id, {
									onSuccess: () => {
										setCandidate(undefined);
										setDraft('');
										setSearch('');
									},
								})
							}
							type="button"
						>
							{t('entities.mergeAction')}
						</button>
						<button
							className="inline-flex h-9 items-center rounded-md border border-border bg-panel px-3 hover:bg-field"
							onClick={() => setCandidate(undefined)}
							type="button"
						>
							{t('common.cancel')}
						</button>
					</div>
				</div>
			) : null}
			{merge.isSuccess ? <StateNotice className="mt-3" title={t('entities.mergeDone')} /> : null}
			{merge.error ? (
				<StateNotice className="mt-3" title={t('entities.mergeFailed')} tone="error">
					{getErrorMessage(merge.error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
		</InspectorPanel>
	);
}

function EntityWorkspace({ entityId }: { entityId: string }) {
	const { t } = useTranslation();
	const isOperator = useIsOperator();
	const entityQuery = useEntity(entityId);
	const edgesQuery = useEntityEdges(entityId);
	const similarQuery = useSimilarEntityLeads({ entityId, limit: 5 });
	const detail = entityQuery.data?.data;

	if (!detail) return <QueryNotice query={entityQuery} />;

	const { aliases, entity, merged_entities: mergedEntities, stories } = detail;
	const attributes = Object.entries(entity.attributes);

	return (
		<>
			<PageHeader
				description={t('entities.detailSummary', {
					corroboration: formatPercent(entity.corroboration_score),
					count: entity.source_count,
				})}
				eyebrow={humanizeIdentifier(entity.type)}
				title={entity.name}
			/>
			<div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_360px]">
				<div className="min-w-0 space-y-4">
					{entity.canonical_id ? (
						<StateNotice title={t('entities.mergedNotice')}>
							<EntityLink id={entity.canonical_id} name={t('entities.openCanonical')} />
						</StateNotice>
					) : null}

					<InspectorPanel title={t('navigation.relationships')}>
						<QueryNotice query={edgesQuery} />
						{edgesQuery.data?.data.length === 0 ? (
							<p className="text-sm text-text-muted">{t('entities.noRelationships')}</p>
						) : null}
						<ul className="divide-y divide-border">
							{edgesQuery.data?.data.map((edge) => (
								<li className="flex flex-wrap items-center gap-2 py-3 text-sm" key={edge.id}>
									<EntityLink id={edge.source_entity_id} name={edge.source_entity_name} />
									<span className="rounded-sm border border-border bg-field px-2 py-1 text-xs text-text-muted">
										{humanizeIdentifier(edge.relationship).toLowerCase()}
									</span>
									<EntityLink id={edge.target_entity_id} name={edge.target_entity_name} />
									{edge.edge_type === 'RELATIONSHIP' ? null : (
										<span className="text-xs text-warning">{t(`entities.edgeType.${edge.edge_type}`)}</span>
									)}
									<span className="ml-auto font-mono text-xs text-text-subtle">{formatPercent(edge.confidence)}</span>
								</li>
							))}
						</ul>
					</InspectorPanel>

					<InspectorPanel title={t('entities.mentions')}>
						{stories.length === 0 ? <p className="text-sm text-text-muted">{t('entities.noMentions')}</p> : null}
						<ul className="divide-y divide-border">
							{stories.map((story) => (
								<li className="flex items-center justify-between gap-4 py-3 text-sm" key={story.id}>
									<StoryLink sourceId={story.source_id} sourceName={null} storyId={story.id} title={story.title} />
									<span className="shrink-0 text-xs text-text-subtle">
										{t('entities.mentionCount', { count: story.mention_count })}
									</span>
								</li>
							))}
						</ul>
					</InspectorPanel>
				</div>

				<div className="min-w-0 space-y-4">
					<InspectorPanel title={t('entities.profile')}>
						{attributes.length > 0 ? (
							<InspectorSection title={t('entities.attributes')}>
								<dl className="space-y-2 text-sm">
									{attributes.map(([key, value]) => (
										<div className="flex justify-between gap-4" key={key}>
											<dt className="text-text-subtle">{humanizeIdentifier(key)}</dt>
											<dd className="min-w-0 break-words text-right text-text">{formatAttribute(value)}</dd>
										</div>
									))}
								</dl>
							</InspectorSection>
						) : null}
						<InspectorSection title={t('entities.aliases')}>
							{isOperator ? (
								<EntityAliasEditor aliases={aliases} entityId={entity.id} />
							) : (
								<p className="text-sm text-text">
									{aliases.length > 0 ? aliases.map((alias) => alias.alias).join(', ') : t('entities.noAliases')}
								</p>
							)}
						</InspectorSection>
						{mergedEntities.length > 0 ? (
							<InspectorSection title={t('entities.mergedEntities')}>
								<p className="text-sm text-text">{mergedEntities.map((item) => item.name).join(', ')}</p>
							</InspectorSection>
						) : null}
					</InspectorPanel>

					<InspectorPanel subtitle={t('entities.similarHint')} title={t('entities.similar')}>
						<QueryNotice query={similarQuery} />
						{similarQuery.data?.data.length === 0 ? (
							<p className="text-sm text-text-muted">{t('entities.noSimilar')}</p>
						) : null}
						<ul className="space-y-3">
							{similarQuery.data?.data.map((item) => (
								<li className="text-sm" key={item.entity_id}>
									<EntityLink id={item.entity_id} name={item.entity_title} />
									<p className="mt-1 text-xs text-text-muted">{item.explanation}</p>
								</li>
							))}
						</ul>
					</InspectorPanel>

					{isOperator && entity.canonical_id === null ? <MergePanel entity={entity} /> : null}
				</div>
			</div>
		</>
	);
}

export function EntityDetailPage() {
	const { entityId = '' } = useParams();
	return <EntityWorkspace entityId={entityId} key={entityId} />;
}
