import { useTranslation } from 'react-i18next';
import { AnalysisButton } from '@/components/AnalysisButton';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink, StoryLink } from '@/components/ReferenceLinks';
import { StateNotice } from '@/components/StateNotice';
import { Tabs } from '@/components/Tabs';
import { type ContradictionStatusFilter, useContradictions } from '@/features/evidence/useContradictions';
import { useEvidenceSummary } from '@/features/evidence/useEvidenceSummary';
import type { ContradictionRecord } from '@/lib/api-types';
import { cn } from '@/lib/cn';
import { formatPercent, humanizeIdentifier } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 20;
const STATUSES: ContradictionStatusFilter[] = ['all', 'potential', 'confirmed', 'dismissed'];
const STATUS_BY_EDGE = {
	CONFIRMED_CONTRADICTION: 'confirmed',
	DISMISSED_CONTRADICTION: 'dismissed',
	POTENTIAL_CONTRADICTION: 'potential',
} as const;

function ClaimSide({
	entityId,
	entityName,
	isFavored,
	value,
}: {
	entityId: string;
	entityName: string | null;
	isFavored: boolean;
	value?: string;
}) {
	const { t } = useTranslation();
	return (
		<div className={cn('rounded-md border border-border bg-panel-raised p-3', isFavored && 'border-success/40')}>
			<EntityLink id={entityId} name={entityName} />
			<p className="mt-2 text-sm text-text">{value || '—'}</p>
			{isFavored ? <p className="mt-2 text-xs text-success">{t('contradictions.favored')}</p> : null}
		</div>
	);
}

function ContradictionCard({ record }: { record: ContradictionRecord }) {
	const { t } = useTranslation();
	const status = STATUS_BY_EDGE[record.edge_type];
	return (
		<li className="panel p-4">
			<div className="flex flex-wrap items-center gap-3">
				<h2 className="font-medium text-text">
					{humanizeIdentifier(record.attributes.attribute || record.relationship)}
				</h2>
				<span className="rounded-sm border border-border bg-field px-2 py-1 text-xs text-text-muted">
					{t(`contradictions.statuses.${status}`)}
				</span>
				<span className="ml-auto text-xs text-text-subtle">
					{t('contradictions.confidence', {
						value: formatPercent(record.analysis?.confidence ?? record.confidence),
					})}
				</span>
			</div>
			<div className="mt-3 grid gap-3 md:grid-cols-2">
				<ClaimSide
					entityId={record.source_entity_id}
					entityName={record.source_entity_name}
					isFavored={record.analysis?.winning_claim === 'A'}
					value={record.attributes.valueA}
				/>
				<ClaimSide
					entityId={record.target_entity_id}
					entityName={record.target_entity_name}
					isFavored={record.analysis?.winning_claim === 'B'}
					value={record.attributes.valueB}
				/>
			</div>
			{record.analysis ? <p className="mt-3 text-sm text-text-muted">{record.analysis.explanation}</p> : null}
			<div className="mt-3 text-sm">
				<StoryLink
					sourceId={record.source_id}
					sourceName={record.source_name}
					storyId={record.story_id}
					title={record.story_title}
				/>
			</div>
		</li>
	);
}

export function ContradictionsPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const status = STATUSES.find((value) => value === filters.get('status')) ?? 'all';
	const contradictionsQuery = useContradictions({ limit: PAGE_SIZE, offset: filters.offset, status });
	const counts = useEvidenceSummary().data?.data.contradictions;

	return (
		<>
			<PageHeader
				actions={<AnalysisButton />}
				description={t('contradictions.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.contradictions')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				<Tabs
					onChange={(value) => filters.update({ status: value === 'all' ? undefined : value })}
					tabs={STATUSES.map((value) => ({
						count: counts && value !== 'all' ? counts[value] : undefined,
						label: value === 'all' ? t('common.all') : t(`contradictions.statuses.${value}`),
						value,
					}))}
					value={status}
				/>
				<QueryNotice query={contradictionsQuery} />
				{contradictionsQuery.data?.data.length === 0 ? <StateNotice title={t('contradictions.empty')} /> : null}
				<ul className="space-y-3">
					{contradictionsQuery.data?.data.map((record) => (
						<ContradictionCard key={record.id} record={record} />
					))}
				</ul>
				<Pagination meta={contradictionsQuery.data?.meta} onChange={filters.setOffset} />
			</div>
		</>
	);
}
