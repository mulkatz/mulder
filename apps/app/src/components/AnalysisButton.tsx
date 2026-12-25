import { useTranslation } from 'react-i18next';
import { PaidJobButton } from '@/components/PaidJobButton';
import { useIsOperator } from '@/features/auth/roles';
import { requestAnalysis } from '@/features/evidence/useEvidenceSnapshots';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';

const EVIDENCE_QUERIES = ['evidence'];

/** Starts the archive-wide analysis. */
export function AnalysisButton() {
	const { t } = useTranslation();
	const isOperator = useIsOperator();
	const isEnabled = useRuntimeConfig().data?.data.analysis_enabled;

	if (!isOperator || isEnabled === undefined) return null;
	if (!isEnabled) return <p className="text-sm text-text-subtle">{t('analysis.disabled')}</p>;

	return <PaidJobButton labels="analysis" mutationFn={requestAnalysis} queryKey={EVIDENCE_QUERIES} />;
}
