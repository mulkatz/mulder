import { useTranslation } from 'react-i18next';
import { InspectorPanel } from '@/components/InspectorPanel';
import { QueryNotice } from '@/components/QueryNotice';
import { useDocumentCredibility, useDocumentQuality } from '@/features/documents/useSourceInsights';
import { formatDate, formatPercent } from '@/lib/format';

/** Quality of the scan or file, and credibility of whoever produced it. */
export function SourceTrust({ sourceId }: { sourceId: string }) {
	const { t, i18n } = useTranslation();
	const qualityQuery = useDocumentQuality(sourceId);
	const credibilityQuery = useDocumentCredibility(sourceId);
	const quality = qualityQuery.data?.data.latest;
	const credibility = credibilityQuery.data?.data;

	return (
		<div className="grid gap-4 lg:grid-cols-2">
			<InspectorPanel subtitle={t('insights.qualityHint')} title={t('insights.quality')}>
				<QueryNotice query={qualityQuery} />
				{qualityQuery.data && !quality ? <p className="text-sm text-text-muted">{t('insights.noQuality')}</p> : null}
				{quality ? (
					<dl className="space-y-2 text-sm">
						<div className="flex justify-between gap-4">
							<dt className="text-text-subtle">{t('insights.rating')}</dt>
							<dd className="text-text">{t(`insights.ratings.${quality.overall_quality}`)}</dd>
						</div>
						<div className="flex justify-between gap-4">
							<dt className="text-text-subtle">{t('insights.path')}</dt>
							<dd className="text-text">{t(`insights.paths.${quality.recommended_path}`)}</dd>
						</div>
						<div className="flex justify-between gap-4">
							<dt className="text-text-subtle">{t('insights.assessed')}</dt>
							<dd className="text-text">{formatDate(quality.assessed_at, i18n.language)}</dd>
						</div>
					</dl>
				) : null}
			</InspectorPanel>
			<InspectorPanel
				subtitle={credibility ? t(`insights.reviewStatus.${credibility.review_status}`) : undefined}
				title={t('insights.credibility')}
			>
				<QueryNotice query={credibilityQuery} />
				{credibilityQuery.data && !credibility ? (
					<p className="text-sm text-text-muted">{t('insights.noCredibility')}</p>
				) : null}
				<ul className="space-y-3">
					{credibility?.dimensions.map((dimension) => (
						<li className="text-sm" key={dimension.id}>
							<div className="flex justify-between gap-4">
								<span className="font-medium text-text">{dimension.label}</span>
								<span className="font-mono text-xs text-text-muted">{formatPercent(dimension.score)}</span>
							</div>
							<p className="mt-1 text-text-muted">{dimension.rationale}</p>
						</li>
					))}
				</ul>
			</InspectorPanel>
		</div>
	);
}
