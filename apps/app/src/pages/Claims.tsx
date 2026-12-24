import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/FilterSelect';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { StoryLink } from '@/components/ReferenceLinks';
import { Toolbar } from '@/components/Toolbar';
import { useClaims } from '@/features/claims/useClaims';
import type { AssertionType, ClaimRecord } from '@/lib/api-types';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;
const ASSERTION_TYPES: AssertionType[] = ['observation', 'interpretation', 'hypothesis'];
const SIGNALS = ['measurement_based', 'contemporaneous', 'corroborated', 'peer_reviewed'] as const;

export function ClaimsPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const assertionType = ASSERTION_TYPES.find((type) => type === filters.get('type'));
	const claimsQuery = useClaims({ assertionType, limit: PAGE_SIZE, offset: filters.offset });

	function signals(claim: ClaimRecord) {
		return SIGNALS.filter((signal) => claim.confidence_metadata[signal]).map((signal) => t(`claims.signals.${signal}`));
	}

	return (
		<>
			<PageHeader
				description={t('claims.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.claimRegistry')}
			/>
			<div className="p-4 sm:p-6">
				<section className="panel overflow-hidden">
					<Toolbar>
						<FilterSelect
							label={t('claims.assertionType')}
							onChange={(value) => filters.update({ type: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...ASSERTION_TYPES.map((value) => ({ label: t(`claims.types.${value}`), value })),
							]}
							value={assertionType ?? ''}
						/>
					</Toolbar>
					<QueryNotice query={claimsQuery} />
					{claimsQuery.data ? (
						<DataTable
							columns={[
								{
									key: 'content',
									header: t('claims.claim'),
									render: (claim) => <p className="max-w-2xl">{claim.content}</p>,
								},
								{
									key: 'type',
									header: t('claims.assertionType'),
									render: (claim) => t(`claims.types.${claim.assertion_type}`),
								},
								{
									key: 'signals',
									header: t('claims.support'),
									render: (claim) => <span className="text-text-muted">{signals(claim).join(', ') || '—'}</span>,
								},
								{
									key: 'story',
									header: t('common.source'),
									render: (claim) => (
										<StoryLink
											sourceId={claim.source_id}
											sourceName={claim.source_name}
											storyId={claim.story_id}
											title={claim.story_title}
										/>
									),
								},
							]}
							emptyMessage={t('claims.empty')}
							getRowKey={(claim) => claim.id}
							minWidth={860}
							rows={claimsQuery.data.data}
						/>
					) : null}
					<Pagination meta={claimsQuery.data?.meta} onChange={filters.setOffset} />
				</section>
			</div>
		</>
	);
}
