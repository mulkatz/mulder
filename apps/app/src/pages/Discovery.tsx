import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink } from '@/components/ReferenceLinks';
import { StateNotice } from '@/components/StateNotice';
import { Tabs } from '@/components/Tabs';
import {
	useClassificationMappingLeads,
	useExternalCorrelationLeads,
	useTemporalPatternLeads,
} from '@/features/discovery/useDiscovery';
import type { PageMeta } from '@/lib/api-types';
import { formatDate, formatPercent, humanizeIdentifier } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 20;
const VIEWS = ['patterns', 'correlations', 'mappings'] as const;

interface Lead {
	id: string;
	title: string;
	subtitle?: string;
	facts: [label: string, value: ReactNode][];
	caveats: string[];
	entities?: { id: string; name: string }[];
}

function LeadList({
	caveats = [],
	leads,
	meta,
	onPageChange,
	query,
}: {
	caveats?: string[];
	leads: Lead[];
	meta?: PageMeta;
	onPageChange: (offset: number) => void;
	query: { error: unknown; isLoading: boolean };
}) {
	const { t } = useTranslation();
	return (
		<>
			<QueryNotice query={query} />
			{caveats.length > 0 ? <StateNotice title={t('discovery.caveat')}>{caveats.join(' ')}</StateNotice> : null}
			{meta && leads.length === 0 ? (
				<StateNotice title={t('discovery.empty')}>{t('discovery.emptyBody')}</StateNotice>
			) : null}
			<div className="grid gap-4 lg:grid-cols-2">
				{leads.map((lead) => (
					<InspectorPanel key={lead.id} subtitle={lead.subtitle} title={lead.title}>
						<dl className="space-y-2 text-sm">
							{lead.facts.map(([label, value]) => (
								<div className="flex justify-between gap-4" key={label}>
									<dt className="text-text-subtle">{label}</dt>
									<dd className="min-w-0 break-words text-right text-text">{value}</dd>
								</div>
							))}
						</dl>
						{lead.entities?.length ? (
							<div className="mt-3 text-sm">
								<p className="text-text-subtle">{t('discovery.entities')}</p>
								<ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
									{lead.entities.map((entity) => (
										<li key={entity.id}>
											<EntityLink id={entity.id} name={entity.name} />
										</li>
									))}
								</ul>
							</div>
						) : null}
						{lead.caveats.map((caveat) => (
							<p className="mt-3 text-xs text-text-muted" key={caveat}>
								{caveat}
							</p>
						))}
					</InspectorPanel>
				))}
			</div>
			<Pagination meta={meta} onChange={onPageChange} />
		</>
	);
}

interface ViewProps {
	offset: number;
	onPageChange: (offset: number) => void;
}

function Patterns({ offset, onPageChange }: ViewProps) {
	const { t, i18n } = useTranslation();
	const query = useTemporalPatternLeads({ limit: PAGE_SIZE, offset });
	const period = (item: { time_start: string; time_end: string }) =>
		`${formatDate(item.time_start, i18n.language)} – ${formatDate(item.time_end, i18n.language)}`;
	const leads: Lead[] = [
		...(query.data?.data.anomalies ?? []).map((item) => ({
			caveats: [...item.caveats, ...(item.bias_warning ? [item.bias_warning] : [])],
			entities: item.contributing_entities,
			facts: [
				[t('discovery.region'), item.region_key],
				[t('discovery.observedRate'), item.observed_rate.toFixed(2)],
				[t('discovery.baselineRate'), item.baseline_rate.toFixed(2)],
				[t('discovery.peak'), formatDate(item.peak_date, i18n.language)],
				[t('discovery.entityCount'), item.entity_count],
			] satisfies Lead['facts'],
			id: item.id,
			subtitle: period(item),
			title: t(`discovery.anomalies.${item.anomaly_type}`),
		})),
		...(query.data?.data.hotspots ?? []).map((item) => ({
			caveats: [...item.caveats, ...(item.bias_warning ? [item.bias_warning] : [])],
			entities: item.contributing_entities,
			facts: [
				[t('discovery.region'), item.region_key],
				[t('discovery.center'), `${item.centroid_lat.toFixed(3)}, ${item.centroid_lng.toFixed(3)}`],
				[t('discovery.radius'), t('discovery.kilometers', { value: item.radius_km.toFixed(1) })],
				[t('discovery.entityCount'), item.entity_count],
			] satisfies Lead['facts'],
			id: item.id,
			subtitle: period(item),
			title: t('discovery.hotspot'),
		})),
	];
	return (
		<LeadList
			caveats={query.data?.caveats}
			leads={leads}
			meta={query.data?.meta}
			onPageChange={onPageChange}
			query={query}
		/>
	);
}

function Correlations({ offset, onPageChange }: ViewProps) {
	const { t } = useTranslation();
	const query = useExternalCorrelationLeads({ limit: PAGE_SIZE, offset });
	const leads: Lead[] = (query.data?.data ?? []).map((item) => ({
		caveats: [item.interpretation_caveat],
		entities: item.contributing_entities,
		facts: [
			[t('discovery.coefficient'), item.coefficient.toFixed(2)],
			[t('discovery.pValue'), item.p_value.toFixed(3)],
			[t('discovery.lag'), item.lag_days],
			[t('discovery.dataPoints'), item.data_point_count],
		],
		id: item.id,
		subtitle: humanizeIdentifier(item.external_source_id),
		title: `${humanizeIdentifier(item.internal_series_key)} ↔ ${humanizeIdentifier(item.external_series_id)}`,
	}));
	return (
		<LeadList
			caveats={query.data?.caveats}
			leads={leads}
			meta={query.data?.meta}
			onPageChange={onPageChange}
			query={query}
		/>
	);
}

function Mappings({ offset, onPageChange }: ViewProps) {
	const { t } = useTranslation();
	const query = useClassificationMappingLeads({ limit: PAGE_SIZE, offset });
	const leads: Lead[] = (query.data?.data ?? []).map((item) => ({
		caveats: [item.rationale],
		facts: [
			[t('discovery.relation'), t(`discovery.mappingTypes.${item.mapping_type}`)],
			[t('discovery.confidence'), formatPercent(item.confidence)],
			[t('common.status'), t(`insights.reviewStatus.${item.review_status}`)],
		],
		id: item.id,
		subtitle: `${item.source_taxonomy_id} → ${item.target_taxonomy_id}`,
		title: `${item.source_category_id} → ${item.target_category_id}`,
	}));
	return (
		<LeadList
			caveats={query.data?.caveats}
			leads={leads}
			meta={query.data?.meta}
			onPageChange={onPageChange}
			query={query}
		/>
	);
}

export function DiscoveryPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const view = VIEWS.find((value) => value === filters.get('view')) ?? 'patterns';
	const View = { correlations: Correlations, mappings: Mappings, patterns: Patterns }[view];

	return (
		<>
			<PageHeader
				description={t('discovery.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.discovery')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				<Tabs
					onChange={(value) => filters.update({ view: value })}
					tabs={VIEWS.map((value) => ({ label: t(`discovery.views.${value}`), value }))}
					value={view}
				/>
				<View offset={filters.offset} onPageChange={filters.setOffset} />
			</div>
		</>
	);
}
