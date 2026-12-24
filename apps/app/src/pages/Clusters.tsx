import { useTranslation } from 'react-i18next';
import { AnalysisButton } from '@/components/AnalysisButton';
import { FilterSelect } from '@/components/FilterSelect';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink } from '@/components/ReferenceLinks';
import { StateNotice } from '@/components/StateNotice';
import { useEvidenceClusters } from '@/features/evidence/useEvidenceSnapshots';
import type { EvidenceClusterRecord, EvidenceClusterType } from '@/lib/api-types';
import { formatDate } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

const CLUSTER_TYPES: EvidenceClusterType[] = ['temporal', 'spatial', 'spatio-temporal'];

function clusterFacts(cluster: EvidenceClusterRecord, locale: string): string {
	const facts: string[] = [];
	if (cluster.time_start || cluster.time_end) {
		facts.push(`${formatDate(cluster.time_start, locale)} – ${formatDate(cluster.time_end, locale)}`);
	}
	if (cluster.center_lat !== null && cluster.center_lng !== null) {
		facts.push(`${cluster.center_lat.toFixed(3)}, ${cluster.center_lng.toFixed(3)}`);
	}
	return facts.join(' · ');
}

export function ClustersPage() {
	const { t, i18n } = useTranslation();
	const filters = useUrlFilters();
	const clusterType = CLUSTER_TYPES.find((value) => value === filters.get('type'));
	const clustersQuery = useEvidenceClusters(clusterType);

	return (
		<>
			<PageHeader
				actions={<AnalysisButton />}
				description={t('clusters.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.clustersAndTimelines')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				<FilterSelect
					label={t('common.type')}
					onChange={(value) => filters.update({ type: value })}
					options={[
						{ label: t('common.all'), value: '' },
						...CLUSTER_TYPES.map((value) => ({ label: t(`clusters.types.${value}`), value })),
					]}
					value={clusterType ?? ''}
				/>
				<QueryNotice query={clustersQuery} />
				{clustersQuery.data?.data.length === 0 ? (
					<StateNotice title={t('clusters.empty')}>{t('clusters.emptyBody')}</StateNotice>
				) : null}
				<div className="grid gap-4 lg:grid-cols-2">
					{clustersQuery.data?.data.map((cluster) => (
						<InspectorPanel
							key={cluster.id}
							subtitle={clusterFacts(cluster, i18n.language)}
							title={t('clusters.title', {
								count: cluster.event_count,
								type: t(`clusters.types.${cluster.cluster_type}`),
							})}
						>
							<ul className="space-y-2 text-sm">
								{cluster.events.map((event) => (
									<li key={event.id}>
										<EntityLink id={event.id} name={event.name} />
									</li>
								))}
							</ul>
						</InspectorPanel>
					))}
				</div>
			</div>
		</>
	);
}
