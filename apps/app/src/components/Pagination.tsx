import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/IconButton';
import type { PageMeta } from '@/lib/api-types';

export function Pagination({ meta, onChange }: { meta?: PageMeta; onChange: (offset: number) => void }) {
	const { t } = useTranslation();
	if (!meta || meta.count === 0) return null;
	const end = Math.min(meta.offset + meta.limit, meta.count);

	return (
		<div className="flex items-center justify-end gap-2 border-t border-border p-3">
			<span className="mr-2 text-xs text-text-subtle">
				{t('workbench.pageRange', { count: meta.count, end, start: Math.min(meta.offset + 1, meta.count) })}
			</span>
			<IconButton
				disabled={meta.offset === 0}
				label={t('workbench.previousPage')}
				onClick={() => onChange(Math.max(0, meta.offset - meta.limit))}
			>
				<ChevronLeft className="size-4" />
			</IconButton>
			<IconButton
				disabled={end >= meta.count}
				label={t('workbench.nextPage')}
				onClick={() => onChange(meta.offset + meta.limit)}
			>
				<ChevronRight className="size-4" />
			</IconButton>
		</div>
	);
}
