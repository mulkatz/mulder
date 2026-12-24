import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

const linkClass = 'font-medium text-text underline-offset-2 hover:text-accent hover:underline';

export function EntityLink({ className, id, name }: { className?: string; id: string; name: string | null }) {
	const { t } = useTranslation();
	if (!name) {
		return <span className="text-text-subtle">{t('workbench.hiddenEntity')}</span>;
	}
	return (
		<Link className={cn(linkClass, className)} onClick={(event) => event.stopPropagation()} to={`/entities/${id}`}>
			{name}
		</Link>
	);
}

export function StoryLink({
	sourceId,
	sourceName,
	storyId,
	title,
}: {
	sourceId: string | null;
	sourceName: string | null;
	storyId: string | null;
	title: string | null;
}) {
	const { t } = useTranslation();
	if (!sourceId || !title) {
		return <span className="text-text-subtle">{t('workbench.noStory')}</span>;
	}
	return (
		<span className="block min-w-0">
			<Link
				className={linkClass}
				onClick={(event) => event.stopPropagation()}
				to={`/sources/${sourceId}${storyId ? `?story=${storyId}` : ''}`}
			>
				{title}
			</Link>
			{sourceName ? <span className="mt-0.5 block truncate text-xs text-text-subtle">{sourceName}</span> : null}
		</span>
	);
}
