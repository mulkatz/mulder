import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AnalysisButton } from '@/components/AnalysisButton';
import { DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/FilterSelect';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { StatusBadge } from '@/components/StatusBadge';
import { Toolbar } from '@/components/Toolbar';
import { useSourceReliability } from '@/features/evidence/useEvidenceSnapshots';
import { formatPercent } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;

export function SourceReliabilityPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const scoredOnly = filters.get('scored') === 'true';
	const reliabilityQuery = useSourceReliability({ limit: PAGE_SIZE, offset: filters.offset, scoredOnly });

	return (
		<>
			<PageHeader
				actions={<AnalysisButton />}
				description={t('reliability.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.sourceReliability')}
			/>
			<div className="p-4 sm:p-6">
				<section className="panel overflow-hidden">
					<Toolbar>
						<FilterSelect
							label={t('reliability.show')}
							onChange={(value) => filters.update({ scored: value })}
							options={[
								{ label: t('common.all'), value: '' },
								{ label: t('reliability.scoredOnly'), value: 'true' },
							]}
							value={scoredOnly ? 'true' : ''}
						/>
					</Toolbar>
					<QueryNotice query={reliabilityQuery} />
					{reliabilityQuery.data ? (
						<DataTable
							columns={[
								{
									key: 'source',
									header: t('common.source'),
									render: (source) => (
										<Link className="font-medium hover:text-accent" to={`/sources/${source.id}`}>
											{source.filename}
										</Link>
									),
								},
								{
									key: 'status',
									header: t('common.status'),
									render: (source) => <StatusBadge status={source.status} />,
								},
								{
									key: 'score',
									header: t('reliability.score'),
									render: (source) =>
										source.reliability_score === null
											? t('reliability.notScored')
											: formatPercent(source.reliability_score),
								},
							]}
							emptyMessage={t('reliability.empty')}
							getRowKey={(source) => source.id}
							minWidth={560}
							rows={reliabilityQuery.data.data}
						/>
					) : null}
					<Pagination meta={reliabilityQuery.data?.meta} onChange={filters.setOffset} />
				</section>
			</div>
		</>
	);
}
