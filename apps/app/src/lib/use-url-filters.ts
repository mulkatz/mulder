import { useSearchParams } from 'react-router-dom';

/** Keeps list filters and pagination in the URL, so views can be shared and survive navigation. */
export function useUrlFilters() {
	const [params, setParams] = useSearchParams();
	const parsedOffset = Number.parseInt(params.get('offset') ?? '0', 10);

	function update(patch: Record<string, string | undefined>) {
		setParams((current) => {
			const next = new URLSearchParams(current);
			if (!('offset' in patch)) next.delete('offset');
			for (const [key, value] of Object.entries(patch)) {
				if (value) next.set(key, value);
				else next.delete(key);
			}
			return next;
		});
	}

	return {
		get: (key: string) => params.get(key) ?? undefined,
		offset: Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0,
		setOffset: (offset: number) => update({ offset: offset > 0 ? String(offset) : undefined }),
		update,
	};
}
