export function formatPercent(value: number | null | undefined): string {
	return value === null || value === undefined ? '—' : `${Math.round(value * 100)}%`;
}

export function formatDate(value: string | null | undefined, locale: string): string {
	if (!value) return '—';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

/** Turns config identifiers such as `case_file` into a readable label without domain knowledge. */
export function humanizeIdentifier(value: string): string {
	const text = value.replaceAll(/[_-]+/g, ' ').trim();
	return text.charAt(0).toUpperCase() + text.slice(1);
}
