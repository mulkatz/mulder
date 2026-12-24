import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnalysisButton } from '@/components/AnalysisButton';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink } from '@/components/ReferenceLinks';
import { StateNotice } from '@/components/StateNotice';
import { useEvidenceChains } from '@/features/evidence/useEvidenceSnapshots';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';

export function EvidenceChainsPage() {
	const { t } = useTranslation();
	const chainsQuery = useEvidenceChains();

	return (
		<>
			<PageHeader
				actions={<AnalysisButton />}
				description={t('chains.description')}
				eyebrow={t('navigation.findings')}
				title={t('navigation.evidenceChains')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				<QueryNotice query={chainsQuery} />
				{chainsQuery.data?.data.length === 0 ? (
					<StateNotice title={t('chains.empty')}>{t('chains.emptyBody')}</StateNotice>
				) : null}
				{chainsQuery.data?.data.map((group) => (
					<InspectorPanel key={group.thesis} title={group.thesis}>
						<ul className="divide-y divide-border">
							{group.chains.map((chain) => (
								<li className="flex flex-wrap items-center gap-3 py-3 text-sm first:pt-0 last:pb-0" key={chain.id}>
									<span className={cn('w-24 text-xs font-medium', chain.supports ? 'text-success' : 'text-danger')}>
										{chain.supports ? t('chains.supports') : t('chains.contradicts')}
									</span>
									<ol className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
										{chain.entities.map((entity, index) => (
											<li className="inline-flex items-center gap-1" key={entity.id}>
												{index > 0 ? <ChevronRight className="size-3.5 text-text-subtle" /> : null}
												<EntityLink id={entity.id} name={entity.name} />
											</li>
										))}
									</ol>
									<span className="text-xs text-text-subtle">
										{t('chains.strength', { value: formatPercent(chain.strength) })}
									</span>
								</li>
							))}
						</ul>
					</InspectorPanel>
				))}
			</div>
		</>
	);
}
