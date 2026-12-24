import { useTranslation } from 'react-i18next';
import { StateNotice } from '@/components/StateNotice';
import { classifyApiError, getErrorMessage } from '@/lib/query-state';

/** Loading and error state for one query. Renders nothing once data is available. */
export function QueryNotice({ query }: { query: { error: unknown; isLoading: boolean } }) {
	const { t } = useTranslation();
	if (query.isLoading) {
		return <StateNotice className="m-3" title={t('common.loading')} tone="loading" />;
	}
	if (!query.error) return null;
	if (classifyApiError(query.error) === 'forbidden') {
		return (
			<StateNotice className="m-3" title={t('workbench.forbiddenTitle')}>
				{t('workbench.forbiddenBody')}
			</StateNotice>
		);
	}
	return (
		<StateNotice className="m-3" title={t('workbench.errorTitle')} tone="error">
			{getErrorMessage(query.error, t('common.apiRequestFailed'))}
		</StateNotice>
	);
}
