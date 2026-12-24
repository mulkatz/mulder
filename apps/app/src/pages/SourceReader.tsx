import type { TFunction } from 'i18next';
import {
	ArrowLeft,
	BookOpen,
	ChevronLeft,
	ChevronRight,
	FileText,
	Languages,
	PanelLeft,
	PanelRight,
	RefreshCcw,
	SplitSquareHorizontal,
	Trash2,
	Workflow,
	ZoomIn,
	ZoomOut,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AddSourcesButton } from '@/components/AddSourcesButton';
import { CodeBlock } from '@/components/CodeBlock';
import { InspectorPanel, InspectorSection } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { PurgeSource } from '@/components/PurgeSource';
import { SourceTrust } from '@/components/SourceTrust';
import { StateNotice } from '@/components/StateNotice';
import { StatusBadge } from '@/components/StatusBadge';
import { Toolbar } from '@/components/Toolbar';
import { TranslatedAnnotatedMarkdown } from '@/components/TranslatedAnnotatedMarkdown';
import { useIsOperator } from '@/features/auth/roles';
import { useDocument } from '@/features/documents/useDocument';
import { useDeleteDocument, useRestoreDocument } from '@/features/documents/useDocumentActions';
import { useDocumentLayout } from '@/features/documents/useDocumentLayout';
import { useDocumentObservability } from '@/features/documents/useDocumentObservability';
import { useDocumentPages } from '@/features/documents/useDocumentPages';
import { useDocumentPdf } from '@/features/documents/useDocumentPdf';
import { useDocumentStories } from '@/features/documents/useDocumentStories';
import {
	useDocumentTranslations,
	useRequestDocumentTranslation,
	useTranslationStories,
} from '@/features/documents/useDocumentTranslations';
import { useContradictions } from '@/features/evidence/useContradictions';
import { useJob } from '@/features/jobs/useJob';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import { locales } from '@/i18n/resources';
import type {
	ContradictionRecord,
	DocumentDetailRecord,
	DocumentStoryRecord,
	EntityRecord,
	TranslatedStoryRecord,
	TranslationRecord,
} from '@/lib/api-types';
import { cn } from '@/lib/cn';
import {
	CONTENT_POLL_INTERVAL_MS,
	getNextPollDelayMs,
	getRetryAfterDelayMs,
	INITIAL_POLL_INTERVAL_MS,
	isRateLimited,
} from '@/lib/polling';
import { getErrorMessage, isApiUnavailableError } from '@/lib/query-state';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

type ReaderViewMode = 'split' | 'original' | 'story';
type StoryContentMode = 'stories' | 'translation';

const READER_MODE_STORAGE_KEY = 'mulder.reader.viewMode';
const PDF_MIN_ZOOM = 0.7;
const PDF_MAX_ZOOM = 2.25;
const PDF_ZOOM_STEP = 0.15;
const ACTIVE_PROCESSING_REFETCH_MS = 5_000;

function isProcessingActive(observability?: ReturnType<typeof useDocumentObservability>['data']) {
	if (!observability) return false;
	const jobStatus = observability.data.job?.status;
	const progress = observability.data.progress;
	return (
		jobStatus === 'pending' ||
		jobStatus === 'running' ||
		progress?.source_status === 'pending' ||
		progress?.source_status === 'processing' ||
		progress?.run_status === 'running'
	);
}

function readInitialReaderMode(): ReaderViewMode {
	if (typeof window === 'undefined') return 'split';
	const stored = window.localStorage.getItem(READER_MODE_STORAGE_KEY);
	return stored === 'split' || stored === 'original' || stored === 'story' ? stored : 'split';
}

function useCompactReader() {
	const [isCompact, setIsCompact] = useState(false);

	useEffect(() => {
		if (typeof window.matchMedia !== 'function') return;
		const media = window.matchMedia('(max-width: 1023px)');
		const handleChange = () => setIsCompact(media.matches);
		handleChange();
		media.addEventListener('change', handleChange);
		return () => media.removeEventListener('change', handleChange);
	}, []);

	return isCompact;
}

function useElementWidth<T extends HTMLElement>() {
	const ref = useRef<T | null>(null);
	const [width, setWidth] = useState(0);

	useEffect(() => {
		const element = ref.current;
		if (!element || typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver((entries) => {
			const entry = entries[0];
			if (entry) {
				setWidth(entry.contentRect.width);
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	return [ref, width] as const;
}

function useObjectUrl(blob?: Blob) {
	const [url, setUrl] = useState<string | undefined>();

	useEffect(() => {
		if (!blob) {
			setUrl(undefined);
			return;
		}
		const nextUrl = URL.createObjectURL(blob);
		setUrl(nextUrl);
		return () => URL.revokeObjectURL(nextUrl);
	}, [blob]);

	return url;
}

function clampNumber(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max);
}

function clampPage(value: number, pageCount: number) {
	return clampNumber(Math.round(value), 1, Math.max(pageCount, 1));
}

function formatPageRange(start: number | null, end: number | null, t: TFunction) {
	if (start === null && end === null) return t('common.notExposed');
	if (start !== null && end !== null && start !== end) return t('reader.pageRange', { start, end });
	return t('reader.singlePage', { page: start ?? end });
}

function formatPercent(value: number | null | undefined, t: TFunction) {
	if (typeof value !== 'number') return t('common.notExposed');
	return t('reader.percentValue', { value: Math.round(value * 100) });
}

function formatLanguage(value: string | null | undefined, locale: string, t: TFunction) {
	if (!value) return t('common.unknown');
	try {
		const displayNames = new Intl.DisplayNames([locale], { type: 'language' });
		return displayNames.of(value) ?? value;
	} catch {
		return value;
	}
}

function formatDateTime(value: string | null | undefined, locale: string) {
	if (!value) return '';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return new Intl.DateTimeFormat(locale, {
		month: 'short',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
	}).format(date);
}

function entityMatchCandidates(entities: EntityRecord[]) {
	const seen = new Set<string>();
	return entities
		.filter((entity) => entity.name.trim().length >= 3)
		.map((entity) => ({ entity, name: entity.name.trim(), key: entity.name.trim().toLowerCase() }))
		.filter((candidate) => {
			if (seen.has(candidate.key)) return false;
			seen.add(candidate.key);
			return true;
		})
		.sort((a, b) => b.name.length - a.name.length);
}

function isWordBoundary(value: string | undefined) {
	return !value || !/[\p{L}\p{N}_]/u.test(value);
}

function findNextEntityMatch(text: string, entities: ReturnType<typeof entityMatchCandidates>, fromIndex: number) {
	const lower = text.toLowerCase();
	let best: { entity: EntityRecord; start: number; end: number } | null = null;

	for (const candidate of entities) {
		let index = lower.indexOf(candidate.key, fromIndex);
		while (index >= 0) {
			const end = index + candidate.name.length;
			if (isWordBoundary(text[index - 1]) && isWordBoundary(text[end])) {
				if (!best || index < best.start || (index === best.start && end > best.end)) {
					best = { entity: candidate.entity, start: index, end };
				}
				break;
			}
			index = lower.indexOf(candidate.key, index + 1);
		}
	}

	return best;
}

function annotateText({
	entities,
	onSelect,
	selectedEntityId,
	text,
}: {
	entities: ReturnType<typeof entityMatchCandidates>;
	onSelect: (entity: EntityRecord) => void;
	selectedEntityId?: string;
	text: string;
}) {
	const parts: ReactNode[] = [];
	let cursor = 0;

	while (cursor < text.length) {
		const match = findNextEntityMatch(text, entities, cursor);
		if (!match) {
			parts.push(text.slice(cursor));
			break;
		}

		if (match.start > cursor) {
			parts.push(text.slice(cursor, match.start));
		}

		const label = text.slice(match.start, match.end);
		parts.push(
			<button
				className={cn(
					'rounded-sm border border-accent/20 bg-accent-soft px-1 text-accent transition-colors hover:border-accent hover:bg-panel',
					selectedEntityId === match.entity.id && 'border-accent bg-panel',
				)}
				key={`${match.entity.id}-${match.start}`}
				onClick={() => onSelect(match.entity)}
				type="button"
			>
				{label}
			</button>,
		);
		cursor = match.end;
	}

	return parts;
}

function AnnotatedMarkdown({
	entities,
	markdown,
	onSelectEntity,
	selectedEntityId,
}: {
	entities: EntityRecord[];
	markdown: string;
	onSelectEntity: (entity: EntityRecord) => void;
	selectedEntityId?: string;
}) {
	const candidates = useMemo(() => entityMatchCandidates(entities), [entities]);

	function annotateChildren(children: ReactNode) {
		return Array.isArray(children)
			? children.map((child, index) =>
					typeof child === 'string' ? (
						annotateText({ entities: candidates, onSelect: onSelectEntity, selectedEntityId, text: child })
					) : (
						// biome-ignore lint/suspicious/noArrayIndexKey: Markdown children have no durable keys.
						<span key={index}>{child}</span>
					),
				)
			: typeof children === 'string'
				? annotateText({ entities: candidates, onSelect: onSelectEntity, selectedEntityId, text: children })
				: children;
	}

	const components: Components = {
		blockquote: ({ children }) => (
			<blockquote className="border-l-2 border-border pl-4 text-text-muted">{annotateChildren(children)}</blockquote>
		),
		code: ({ children }) => (
			<code className="rounded-sm bg-field px-1 py-0.5 font-mono text-[0.9em] text-text">{children}</code>
		),
		h1: ({ children }) => <h1 className="text-2xl font-semibold text-text">{annotateChildren(children)}</h1>,
		h2: ({ children }) => <h2 className="text-xl font-semibold text-text">{annotateChildren(children)}</h2>,
		h3: ({ children }) => <h3 className="text-lg font-semibold text-text">{annotateChildren(children)}</h3>,
		li: ({ children }) => <li className="pl-1">{annotateChildren(children)}</li>,
		ol: ({ children }) => <ol className="list-decimal space-y-2 pl-5">{children}</ol>,
		p: ({ children }) => <p>{annotateChildren(children)}</p>,
		strong: ({ children }) => <strong className="font-semibold text-text">{annotateChildren(children)}</strong>,
		ul: ({ children }) => <ul className="list-disc space-y-2 pl-5">{children}</ul>,
	};

	return (
		<div className="space-y-4 text-sm leading-7 text-text">
			<ReactMarkdown components={components}>{markdown}</ReactMarkdown>
		</div>
	);
}

function PlainMarkdown({ markdown }: { markdown: string }) {
	const components: Components = {
		blockquote: ({ children }) => (
			<blockquote className="border-l-2 border-border pl-4 text-text-muted">{children}</blockquote>
		),
		code: ({ children }) => (
			<code className="rounded-sm bg-field px-1 py-0.5 font-mono text-[0.9em] text-text">{children}</code>
		),
		h1: ({ children }) => <h1 className="text-2xl font-semibold text-text">{children}</h1>,
		h2: ({ children }) => <h2 className="text-xl font-semibold text-text">{children}</h2>,
		h3: ({ children }) => <h3 className="text-lg font-semibold text-text">{children}</h3>,
		li: ({ children }) => <li className="pl-1">{children}</li>,
		ol: ({ children }) => <ol className="list-decimal space-y-2 pl-5">{children}</ol>,
		p: ({ children }) => <p>{children}</p>,
		strong: ({ children }) => <strong className="font-semibold text-text">{children}</strong>,
		ul: ({ children }) => <ul className="list-disc space-y-2 pl-5">{children}</ul>,
	};

	return (
		<div className="space-y-4 text-sm leading-7 text-text">
			<ReactMarkdown components={components}>{markdown}</ReactMarkdown>
		</div>
	);
}

function ViewModeButton({
	children,
	isActive,
	onClick,
}: {
	children: ReactNode;
	isActive: boolean;
	onClick: () => void;
}) {
	return (
		<button
			className={cn(
				'inline-flex h-8 items-center gap-2 rounded-sm px-3 text-sm text-text-muted transition-colors hover:text-text',
				isActive && 'bg-panel text-text shadow-soft',
			)}
			onClick={onClick}
			type="button"
		>
			{children}
		</button>
	);
}

function OriginalPane({
	layoutError,
	layoutIsLoading,
	layoutText,
	pageCount,
	pagesError,
	pagesIsLoading,
	sourceId,
	sourceFilename,
	story,
}: {
	layoutError: unknown;
	layoutIsLoading: boolean;
	layoutText?: string;
	pageCount?: number;
	pagesError: unknown;
	pagesIsLoading: boolean;
	sourceId: string;
	sourceFilename?: string;
	story?: DocumentStoryRecord;
}) {
	const { t } = useTranslation();
	const isPdf = sourceFilename?.toLowerCase().endsWith('.pdf') ?? true;
	const pdfQuery = useDocumentPdf(sourceId, { enabled: isPdf });
	const pdfUrl = useObjectUrl(pdfQuery.data);
	const [viewerRef, viewerWidth] = useElementWidth<HTMLDivElement>();
	const [pageNumber, setPageNumber] = useState(story?.page_start ?? 1);
	const [pageInput, setPageInput] = useState(String(story?.page_start ?? 1));
	const [pdfPageCount, setPdfPageCount] = useState<number | undefined>();
	const [zoom, setZoom] = useState(1);
	const effectivePageCount = pdfPageCount ?? pageCount ?? 1;
	const requestedStoryPage = story?.page_start ?? 1;
	const pageWidth = viewerWidth > 0 ? Math.max(280, Math.floor((viewerWidth - 32) * zoom)) : undefined;

	useEffect(() => {
		const nextPage = clampPage(requestedStoryPage, effectivePageCount);
		setPageNumber(nextPage);
		setPageInput(String(nextPage));
	}, [effectivePageCount, requestedStoryPage]);

	function updatePage(nextPage: number) {
		const clampedPage = clampPage(nextPage, effectivePageCount);
		setPageNumber(clampedPage);
		setPageInput(String(clampedPage));
	}

	function commitPageInput() {
		const parsed = Number.parseInt(pageInput, 10);
		updatePage(Number.isFinite(parsed) ? parsed : pageNumber);
	}

	function updateZoom(nextZoom: number) {
		setZoom(clampNumber(nextZoom, PDF_MIN_ZOOM, PDF_MAX_ZOOM));
	}

	return (
		<section className="panel flex min-h-[640px] min-w-0 flex-col overflow-hidden">
			<Toolbar>
				<div className="flex items-center gap-2">
					<FileText className="size-4 text-accent" />
					<h2 className="font-medium text-text">{t('reader.originalDocument')}</h2>
				</div>
				<div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
					<span className="text-xs text-text-subtle">
						{pagesIsLoading || pdfQuery.isLoading
							? t('reader.pagesLoading')
							: pagesError
								? t('reader.pagesUnavailable')
								: t('reader.pageCount', { count: pdfPageCount ?? pageCount ?? 0 })}
					</span>
					<div className="hidden items-center gap-1 rounded-md border border-border bg-field p-1 sm:flex">
						<button
							aria-label={t('reader.previousPage')}
							className="inline-flex size-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-panel hover:text-text disabled:text-text-faint"
							disabled={pageNumber <= 1}
							onClick={() => updatePage(pageNumber - 1)}
							title={t('reader.previousPage')}
							type="button"
						>
							<ChevronLeft className="size-4" />
						</button>
						<label className="flex items-center gap-1 px-1 text-xs text-text-subtle">
							<span className="sr-only">{t('reader.pageInputLabel')}</span>
							<input
								aria-label={t('reader.pageInputLabel')}
								className="h-7 w-12 rounded-sm border border-border bg-panel px-1 text-center font-mono text-xs text-text outline-none focus:border-accent"
								inputMode="numeric"
								onBlur={commitPageInput}
								onChange={(event) => setPageInput(event.target.value)}
								onKeyDown={(event) => {
									if (event.key === 'Enter') {
										commitPageInput();
										event.currentTarget.blur();
									}
								}}
								value={pageInput}
							/>
							<span aria-hidden="true">/</span>
							<span className="font-mono text-text-muted">{effectivePageCount}</span>
						</label>
						<button
							aria-label={t('reader.nextPage')}
							className="inline-flex size-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-panel hover:text-text disabled:text-text-faint"
							disabled={pageNumber >= effectivePageCount}
							onClick={() => updatePage(pageNumber + 1)}
							title={t('reader.nextPage')}
							type="button"
						>
							<ChevronRight className="size-4" />
						</button>
					</div>
					<div className="hidden items-center gap-1 rounded-md border border-border bg-field p-1 md:flex">
						<button
							aria-label={t('reader.zoomOut')}
							className="inline-flex size-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-panel hover:text-text disabled:text-text-faint"
							disabled={zoom <= PDF_MIN_ZOOM}
							onClick={() => updateZoom(zoom - PDF_ZOOM_STEP)}
							title={t('reader.zoomOut')}
							type="button"
						>
							<ZoomOut className="size-4" />
						</button>
						<button
							aria-label={t('reader.resetZoom')}
							className="inline-flex size-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-panel hover:text-text"
							onClick={() => updateZoom(1)}
							title={t('reader.resetZoom')}
							type="button"
						>
							<RefreshCcw className="size-4" />
						</button>
						<button
							aria-label={t('reader.zoomIn')}
							className="inline-flex size-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-panel hover:text-text disabled:text-text-faint"
							disabled={zoom >= PDF_MAX_ZOOM}
							onClick={() => updateZoom(zoom + PDF_ZOOM_STEP)}
							title={t('reader.zoomIn')}
							type="button"
						>
							<ZoomIn className="size-4" />
						</button>
					</div>
				</div>
			</Toolbar>
			<div className="grid min-h-0 flex-1 gap-3 p-3 xl:grid-rows-[minmax(420px,1fr)_220px]">
				<div
					className="min-h-[420px] overflow-auto rounded-md border border-border bg-panel-raised p-3"
					ref={viewerRef}
				>
					{!isPdf ? (
						<StateNotice title={t('reader.originalPreviewUnavailableTitle')}>
							{t('reader.originalPreviewUnavailableBody')}
						</StateNotice>
					) : null}
					{isPdf && pdfQuery.isLoading ? <StateNotice tone="loading" title={t('reader.pdfLoadingTitle')} /> : null}
					{pdfQuery.error ? (
						<StateNotice
							tone="error"
							title={
								isApiUnavailableError(pdfQuery.error) ? t('reader.pdfUnavailableTitle') : t('reader.pdfErrorTitle')
							}
						>
							<p>{getErrorMessage(pdfQuery.error, t('reader.pdfUnavailableBody'))}</p>
							<div>
								<button
									className="mt-3 inline-flex h-8 items-center rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field"
									onClick={() => pdfQuery.refetch()}
									type="button"
								>
									{t('common.retry')}
								</button>
							</div>
						</StateNotice>
					) : null}
					{pdfUrl ? (
						<div className="flex min-h-[400px] justify-center">
							<Document
								error={
									<StateNotice tone="error" title={t('reader.pdfRenderErrorTitle')}>
										{t('reader.pdfRenderErrorBody')}
									</StateNotice>
								}
								file={pdfUrl}
								loading={<StateNotice tone="loading" title={t('reader.pdfRenderLoadingTitle')} />}
								onLoadSuccess={({ numPages }) => {
									setPdfPageCount(numPages);
									updatePage(pageNumber);
								}}
							>
								<Page
									className="overflow-hidden rounded-sm shadow-soft"
									loading={<StateNotice tone="loading" title={t('reader.pdfPageLoadingTitle')} />}
									pageNumber={pageNumber}
									renderAnnotationLayer
									renderTextLayer
									width={pageWidth}
								/>
							</Document>
						</div>
					) : null}
				</div>
				<div className="min-h-0 overflow-hidden rounded-md border border-border bg-panel-raised">
					<div className="border-b border-border px-3 py-2 text-xs font-medium text-text-subtle">
						{t('reader.layoutPreview')}
					</div>
					<div className="h-full overflow-auto p-3">
						{layoutIsLoading ? <StateNotice tone="loading" title={t('reader.layoutLoadingTitle')} /> : null}
						{layoutError ? (
							<StateNotice
								tone="error"
								title={
									isApiUnavailableError(layoutError) ? t('reader.layoutUnavailableTitle') : t('reader.layoutErrorTitle')
								}
							>
								{getErrorMessage(layoutError, t('common.apiRequestFailed'))}
							</StateNotice>
						) : null}
						{layoutText ? (
							<pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-text-muted">
								{layoutText.slice(0, 5000)}
							</pre>
						) : null}
					</div>
				</div>
			</div>
		</section>
	);
}

function StoryRail({
	onSelect,
	selectedStoryId,
	stories,
}: {
	onSelect: (storyId: string) => void;
	selectedStoryId?: string;
	stories: DocumentStoryRecord[];
}) {
	const { t, i18n } = useTranslation();

	return (
		<div className="space-y-2 border-b border-border p-3 lg:max-h-[640px] lg:overflow-auto lg:border-r lg:border-b-0">
			<p className="text-xs font-medium text-text-subtle">{t('reader.storyRailTitle')}</p>
			{stories.map((story) => (
				<button
					className={cn(
						'w-full rounded-md border border-border bg-panel-raised p-3 text-left transition-colors hover:border-border-strong hover:bg-field',
						selectedStoryId === story.id && 'border-accent bg-accent-soft',
					)}
					key={story.id}
					onClick={() => onSelect(story.id)}
					type="button"
				>
					<p className="line-clamp-2 text-sm font-medium text-text">{story.title}</p>
					<div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-text-subtle">
						<span>{formatPageRange(story.page_start, story.page_end, t)}</span>
						<span>{formatLanguage(story.language, i18n.language, t)}</span>
						{story.category ? <span>{story.category}</span> : null}
					</div>
					<div className="mt-2 flex items-center justify-between gap-2">
						<StatusBadge status={story.status} />
						<span className="font-mono text-[11px] text-text-subtle">
							{formatPercent(story.extraction_confidence, t)}
						</span>
					</div>
				</button>
			))}
		</div>
	);
}

function TranslatedStoryRail({
	onSelect,
	originalStories,
	selectedStoryId,
	stories,
}: {
	onSelect: (storyId: string) => void;
	originalStories: DocumentStoryRecord[];
	selectedStoryId?: string;
	stories: TranslatedStoryRecord[];
}) {
	const { t, i18n } = useTranslation();
	const storyById = useMemo(() => new Map(originalStories.map((story) => [story.id, story])), [originalStories]);

	return (
		<div className="space-y-2 border-b border-border p-3 lg:max-h-[640px] lg:overflow-auto lg:border-r lg:border-b-0">
			<p className="text-xs font-medium text-text-subtle">{t('reader.storyRailTitle')}</p>
			{stories.map((story) => {
				const originalStory = storyById.get(story.story_id);
				return (
					<button
						className={cn(
							'w-full rounded-md border border-border bg-panel-raised p-3 text-left transition-colors hover:border-border-strong hover:bg-field',
							selectedStoryId === story.story_id && 'border-accent bg-accent-soft',
						)}
						key={story.id}
						onClick={() => onSelect(story.story_id)}
						type="button"
					>
						<p className="line-clamp-2 text-sm font-medium text-text">{story.title}</p>
						<div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-text-subtle">
							<span>
								{originalStory
									? formatPageRange(originalStory.page_start, originalStory.page_end, t)
									: formatLanguage(story.target_language, i18n.language, t)}
							</span>
							{originalStory ? <span>{formatLanguage(originalStory.language, i18n.language, t)}</span> : null}
							{originalStory?.category ? <span>{originalStory.category}</span> : null}
							<span>{formatLanguage(story.target_language, i18n.language, t)}</span>
						</div>
						<div className="mt-2 flex items-center justify-between gap-2">
							<StatusBadge status={originalStory?.status ?? 'current'} />
							<div className="flex items-center gap-2 font-mono text-[11px] text-text-subtle">
								{originalStory ? <span>{formatPercent(originalStory.extraction_confidence, t)}</span> : null}
								<span>{t('reader.translationMentionCount', { count: story.mentions.length })}</span>
							</div>
						</div>
					</button>
				);
			})}
		</div>
	);
}

function TranslationControls({
	contentMode,
	isJobRunning,
	isRequesting,
	onRefresh,
	onRequest,
	onShowStories,
	onShowTranslation,
	originalLanguage,
	requestDisabled,
	targetLanguage,
	targetLanguages,
	setTargetLanguage,
	setTargetLanguageTouched,
	translation,
}: {
	contentMode: StoryContentMode;
	isJobRunning: boolean;
	isRequesting: boolean;
	onRefresh: () => void;
	onRequest: () => void;
	onShowStories: () => void;
	onShowTranslation: () => void;
	originalLanguage?: string | null;
	requestDisabled: boolean;
	targetLanguage: string;
	targetLanguages: string[];
	setTargetLanguage: (language: string) => void;
	setTargetLanguageTouched: (touched: boolean) => void;
	translation?: TranslationRecord;
}) {
	const { t, i18n } = useTranslation();

	return (
		<div className="rounded-md border border-border bg-panel-raised p-3">
			<div className="flex flex-wrap items-center gap-2">
				<Languages className="size-4 text-accent" />
				<span className="text-sm text-text-muted">
					{t('reader.originalLanguage', { language: formatLanguage(originalLanguage, i18n.language, t) })}
				</span>
				<label className="field inline-flex h-8 items-center gap-2 px-2 text-sm">
					<span className="text-text-subtle">{t('reader.targetLanguage')}</span>
					<select
						className="bg-transparent text-text outline-none"
						onChange={(event) => {
							setTargetLanguageTouched(true);
							setTargetLanguage(event.target.value);
						}}
						value={targetLanguage}
					>
						{targetLanguages.map((language) => (
							<option key={language} value={language}>
								{formatLanguage(language, i18n.language, t)}
							</option>
						))}
					</select>
				</label>
				<button
					className="inline-flex h-8 items-center rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:text-text-faint"
					disabled={requestDisabled || isRequesting || isJobRunning}
					onClick={translation ? onRefresh : onRequest}
					type="button"
				>
					{translation ? t('reader.translateAgain') : t('reader.translate')}
				</button>
			</div>
			<div className="mt-3 flex flex-wrap items-center gap-2">
				<button
					className={cn(
						'inline-flex h-8 items-center rounded-sm px-3 text-sm text-text-muted transition-colors hover:text-text',
						contentMode === 'stories' && 'bg-panel text-text shadow-soft',
					)}
					onClick={onShowStories}
					type="button"
				>
					{t('reader.extractedStoriesView')}
				</button>
				<button
					className={cn(
						'inline-flex h-8 items-center rounded-sm px-3 text-sm text-text-muted transition-colors hover:text-text',
						contentMode === 'translation' && 'bg-panel text-text shadow-soft',
					)}
					onClick={onShowTranslation}
					type="button"
				>
					{t('reader.translatedSourceView')}
				</button>
				<span className="text-xs text-text-subtle">
					{isJobRunning
						? t('reader.translationJobRunning')
						: translation
							? t('reader.translationCurrent')
							: t('reader.translationNotRequested')}
				</span>
			</div>
		</div>
	);
}

function formatExtractionRoute(path: string | null | undefined, t: TFunction) {
	if (!path) return t('reader.extractionRoutePending');
	return path === 'standard' ? t('reader.extractionRouteNative') : t('reader.extractionRouteDocumentAi');
}

function formatPipelineStep(step: string, t: TFunction) {
	return t(`pipelineSteps.${step}`, { defaultValue: step });
}

function firstKnownStoryLanguage(stories: DocumentStoryRecord[]): string | null {
	return (
		stories.map((story) => story.language?.trim().toLowerCase()).find((language) => language && language !== 'und') ??
		null
	);
}

function defaultTargetForSourceLanguage(
	sourceLanguage: string | null | undefined,
	uiLanguage: string,
	targetLanguages: string[],
	configDefault?: string,
): string {
	const normalized = sourceLanguage?.trim().toLowerCase();
	const supported = targetLanguages.length > 0 ? targetLanguages : [...locales];
	const preferred = [configDefault, uiLanguage.startsWith('de') ? 'de' : 'en', 'de', 'en'].filter(
		(value): value is string => Boolean(value),
	);
	return preferred.find((language) => supported.includes(language) && language !== normalized) ?? supported[0] ?? 'en';
}

function formatQualitySignal(value: number | null | undefined, t: TFunction) {
	return typeof value === 'number' ? `${Math.round(value * 100)}%` : t('common.notExposed');
}

function formatPageCoverage(value: NonNullable<DocumentDetailRecord['quality']>['page_coverage'], t: TFunction) {
	if (!value) return t('common.notExposed');
	const ratio = typeof value.ratio === 'number' ? formatQualitySignal(value.ratio, t) : t('common.notExposed');
	return t('reader.qualityPageCoverageValue', {
		pagesReadable: value.pages_readable,
		pagesTotal: value.pages_total,
		ratio,
	});
}

function EntityContextPanel({ entity }: { entity?: EntityRecord }) {
	const { t } = useTranslation();

	if (!entity) {
		return (
			<StateNotice title={t('reader.noAnnotationSelectedTitle')}>{t('reader.noAnnotationSelectedBody')}</StateNotice>
		);
	}

	return (
		<div className="space-y-3">
			<div className="rounded-md border border-border bg-panel-raised p-3">
				<p className="text-sm font-medium text-text">{entity.name}</p>
				<p className="mt-1 text-xs text-text-muted">{entity.type}</p>
				<div className="mt-3 grid grid-cols-2 gap-2 text-xs">
					<div className="rounded-md bg-field p-2">
						<p className="text-text-subtle">{t('reader.corroboration')}</p>
						<p className="mt-1 font-mono text-text">{formatPercent(entity.corroboration_score, t)}</p>
					</div>
					<div className="rounded-md bg-field p-2">
						<p className="text-text-subtle">{t('reader.sourceCount')}</p>
						<p className="mt-1 font-mono text-text">{entity.source_count}</p>
					</div>
				</div>
				<p className="mt-3 text-xs text-text-muted">
					{t('reader.taxonomyStatus', { status: t(`reader.taxonomy_${entity.taxonomy_status}`) })}
				</p>
			</div>
			{Object.keys(entity.attributes).length > 0 ? (
				<CodeBlock label={t('reader.entityAttributes')} value={entity.attributes} />
			) : (
				<StateNotice title={t('reader.noAttributesTitle')}>{t('reader.noAttributesBody')}</StateNotice>
			)}
		</div>
	);
}

function EvidenceSignals({
	error,
	isLoading,
	signals,
}: {
	error: unknown;
	isLoading: boolean;
	signals: ContradictionRecord[];
}) {
	const { t } = useTranslation();

	if (isLoading) {
		return <StateNotice tone="loading" title={t('reader.evidenceSignalsLoadingTitle')} />;
	}

	if (error) {
		return (
			<StateNotice
				tone="error"
				title={
					isApiUnavailableError(error)
						? t('reader.evidenceSignalsUnavailableTitle')
						: t('reader.evidenceSignalsErrorTitle')
				}
			>
				{getErrorMessage(error, t('common.apiRequestFailed'))}
			</StateNotice>
		);
	}

	if (signals.length === 0) {
		return <StateNotice title={t('reader.noEvidenceSignalsTitle')}>{t('reader.noEvidenceSignalsBody')}</StateNotice>;
	}

	return (
		<div className="space-y-2">
			{signals.map((signal) => (
				<div className="rounded-md border border-border bg-panel-raised p-3" key={signal.id}>
					<div className="flex items-center justify-between gap-3">
						<p className="text-sm font-medium text-text">{signal.relationship}</p>
						<StatusBadge
							status={
								signal.edge_type === 'CONFIRMED_CONTRADICTION'
									? 'contradicted'
									: signal.edge_type === 'DISMISSED_CONTRADICTION'
										? 'unverified'
										: 'watching'
							}
						/>
					</div>
					<p className="mt-2 text-sm text-text-muted">
						{signal.analysis?.explanation ?? t('reader.contradictionNeedsReview')}
					</p>
				</div>
			))}
		</div>
	);
}

function StoryPane({
	activeProcessing,
	contradictionsError,
	contradictionsIsLoading,
	onSelectEntity,
	onSelectStory,
	selectedEntity,
	selectedStory,
	selectedStoryId,
	setTargetLanguage,
	setTargetLanguageTouched,
	signals,
	sourceId,
	sourceLanguage,
	stories,
	storiesError,
	storiesIsLoading,
	targetLanguage,
	targetLanguages,
}: {
	activeProcessing: boolean;
	contradictionsError: unknown;
	contradictionsIsLoading: boolean;
	onSelectEntity: (entity: EntityRecord) => void;
	onSelectStory: (storyId: string) => void;
	selectedEntity?: EntityRecord;
	selectedStory?: DocumentStoryRecord;
	selectedStoryId?: string;
	setTargetLanguage: (language: string) => void;
	setTargetLanguageTouched: (touched: boolean) => void;
	signals: ContradictionRecord[];
	sourceId?: string;
	sourceLanguage?: string | null;
	stories: DocumentStoryRecord[];
	storiesError: unknown;
	storiesIsLoading: boolean;
	targetLanguage: string;
	targetLanguages: string[];
}) {
	const { t, i18n } = useTranslation();
	const [contentMode, setContentMode] = useState<StoryContentMode>('stories');
	const [translationJobId, setTranslationJobId] = useState<string | undefined>();
	const [translationPolling, setTranslationPolling] = useState(false);
	const [translationPollMs, setTranslationPollMs] = useState(INITIAL_POLL_INTERVAL_MS);
	const translationsQuery = useDocumentTranslations(sourceId, { status: 'current', targetLanguage });
	const requestTranslation = useRequestDocumentTranslation(sourceId);
	const translationJobQuery = useJob(translationJobId, {
		refetchInterval: translationPolling ? translationPollMs : false,
	});
	const translationJobStatus = translationJobQuery.data?.data.job.status;
	const isTranslationJobRunning = translationJobStatus === 'pending' || translationJobStatus === 'running';
	const translationFailureLog =
		translationJobStatus === 'failed' || translationJobStatus === 'dead_letter'
			? translationJobQuery.data?.data.job.error_log
			: null;
	const currentTranslation = translationsQuery.data?.data[0];
	const translatedStoriesQuery = useTranslationStories(currentTranslation?.id);
	const translatedStories = translatedStoriesQuery.data?.data.stories ?? [];
	const selectedTranslatedStory =
		translatedStories.find((story) => story.story_id === selectedStoryId) ?? translatedStories[0];
	const refetchTranslations = translationsQuery.refetch;

	useEffect(() => {
		if (translationJobStatus === 'completed') {
			setTranslationPolling(false);
			void refetchTranslations();
			setContentMode('translation');
			setTranslationJobId(undefined);
		}
		if (translationJobStatus === 'failed' || translationJobStatus === 'dead_letter') {
			setTranslationPolling(false);
		}
	}, [refetchTranslations, translationJobStatus]);

	useEffect(() => {
		if (!translationPolling) return;
		if (isTranslationJobRunning) {
			setTranslationPollMs(ACTIVE_PROCESSING_REFETCH_MS);
		}
		if (translationJobQuery.error && isRateLimited(translationJobQuery.error)) {
			setTranslationPollMs(getRetryAfterDelayMs(translationJobQuery.error));
		}
	}, [isTranslationJobRunning, translationJobQuery.error, translationPolling]);

	function submitTranslation(refresh: boolean) {
		if (!sourceId) return;
		setTranslationPolling(false);
		setTranslationJobId(undefined);
		requestTranslation.mutate(
			{
				output_format: 'markdown',
				pipeline_path: 'translation_only',
				refresh,
				target_language: targetLanguage,
			},
			{
				onSuccess: (response) => {
					setContentMode('translation');
					if ('links' in response) {
						setTranslationJobId(response.data.job_id);
						setTranslationPollMs(INITIAL_POLL_INTERVAL_MS);
						setTranslationPolling(true);
					} else {
						setTranslationPolling(false);
						setTranslationJobId(undefined);
						void refetchTranslations();
					}
				},
			},
		);
	}

	return (
		<section className="panel min-w-0 overflow-hidden">
			<Toolbar>
				<div className="flex items-center gap-2">
					<BookOpen className="size-4 text-accent" />
					<h2 className="font-medium text-text">{t('reader.storyWorkspace')}</h2>
				</div>
			</Toolbar>
			<div className="border-b border-border p-3">
				<TranslationControls
					contentMode={contentMode}
					isJobRunning={isTranslationJobRunning}
					isRequesting={requestTranslation.isPending}
					onRefresh={() => submitTranslation(true)}
					onRequest={() => submitTranslation(false)}
					onShowStories={() => setContentMode('stories')}
					onShowTranslation={() => setContentMode('translation')}
					originalLanguage={sourceLanguage ?? selectedStory?.language}
					requestDisabled={!sourceId || targetLanguages.length === 0}
					setTargetLanguage={setTargetLanguage}
					setTargetLanguageTouched={setTargetLanguageTouched}
					targetLanguage={targetLanguage}
					targetLanguages={targetLanguages}
					translation={currentTranslation}
				/>
			</div>
			{translationsQuery.error || requestTranslation.error || translationJobQuery.error ? (
				<div className="border-b border-border p-3">
					<StateNotice
						tone="error"
						title={
							isApiUnavailableError(translationsQuery.error ?? requestTranslation.error ?? translationJobQuery.error)
								? t('reader.translationUnavailableTitle')
								: t('reader.translationErrorTitle')
						}
					>
						{getErrorMessage(
							translationsQuery.error ?? requestTranslation.error ?? translationJobQuery.error,
							t('common.apiRequestFailed'),
						)}
					</StateNotice>
				</div>
			) : null}
			{translationJobStatus === 'failed' || translationJobStatus === 'dead_letter' ? (
				<div className="border-b border-border p-3">
					<StateNotice tone="error" title={t('reader.translationFailedTitle')}>
						{t('reader.translationFailedBody')}
						{translationFailureLog ? (
							<div className="mt-3">
								<p className="text-xs font-medium text-danger">{t('reader.translationFailureDetailLabel')}</p>
								<pre className="mt-2 max-h-40 overflow-auto rounded-md border border-border bg-panel-raised p-3 text-xs text-text-muted">
									{translationFailureLog}
								</pre>
							</div>
						) : null}
					</StateNotice>
				</div>
			) : null}
			{storiesIsLoading ? (
				<div className="border-b border-border p-3">
					<StateNotice tone="loading" title={t('reader.storiesLoadingTitle')} />
				</div>
			) : null}
			{storiesError ? (
				<div className="border-b border-border p-3">
					<StateNotice
						tone="error"
						title={
							isApiUnavailableError(storiesError) ? t('reader.storiesUnavailableTitle') : t('reader.storiesErrorTitle')
						}
					>
						{getErrorMessage(storiesError, t('common.apiRequestFailed'))}
					</StateNotice>
				</div>
			) : null}
			{contentMode === 'stories' && !storiesIsLoading && !storiesError && stories.length === 0 ? (
				<div className="p-3">
					<StateNotice title={activeProcessing ? t('reader.storiesProcessingTitle') : t('reader.noStoriesTitle')}>
						{activeProcessing ? t('reader.storiesProcessingBody') : t('reader.noStoriesBody')}
					</StateNotice>
				</div>
			) : null}
			{contentMode === 'translation' ? (
				currentTranslation && translatedStories.length > 0 ? (
					<div className="grid min-h-[640px] lg:grid-cols-[250px_minmax(0,1fr)]">
						<TranslatedStoryRail
							onSelect={onSelectStory}
							originalStories={stories}
							selectedStoryId={selectedStoryId}
							stories={translatedStories}
						/>
						<div className="grid min-w-0 gap-4 p-4 2xl:grid-cols-[minmax(0,1fr)_300px]">
							<div className="min-w-0 space-y-4">
								{selectedTranslatedStory ? (
									<>
										<div className="space-y-3">
											<div className="flex flex-wrap items-start justify-between gap-3">
												<div className="min-w-0">
													<p className="text-xs text-text-subtle">
														{t('reader.translationMeta', {
															language: formatLanguage(currentTranslation.target_language, i18n.language, t),
														})}
													</p>
													<h2 className="mt-1 text-2xl font-semibold text-text">{selectedTranslatedStory.title}</h2>
													{selectedTranslatedStory.subtitle ? (
														<p className="mt-1 text-sm text-text-muted">{selectedTranslatedStory.subtitle}</p>
													) : null}
												</div>
												<StatusBadge status={currentTranslation.status} />
											</div>
										</div>
										<div className="rounded-md border border-border bg-panel-raised p-5">
											{selectedTranslatedStory.mentions.length === 0 ? (
												<StateNotice title={t('reader.translationNoVerifiedSpansTitle')}>
													{t('reader.translationNoVerifiedSpansBody')}
												</StateNotice>
											) : null}
											<div className="mt-3">
												<TranslatedAnnotatedMarkdown
													markdown={selectedTranslatedStory.markdown}
													mentions={selectedTranslatedStory.mentions}
													onSelectEntity={onSelectEntity}
													selectedEntityId={selectedEntity?.id}
												/>
											</div>
										</div>
									</>
								) : null}
							</div>
							<div className="space-y-4">
								<InspectorPanel title={t('reader.linkedContext')}>
									<InspectorSection title={t('reader.entityContext')}>
										<EntityContextPanel entity={selectedEntity} />
									</InspectorSection>
									<InspectorSection title={t('reader.evidenceSignals')}>
										<EvidenceSignals
											error={contradictionsError}
											isLoading={contradictionsIsLoading}
											signals={signals}
										/>
									</InspectorSection>
								</InspectorPanel>
							</div>
						</div>
					</div>
				) : (
					<div className="grid min-h-[640px] gap-4 p-4 2xl:grid-cols-[minmax(0,1fr)_300px]">
						<div className="min-w-0 space-y-4">
							{translationsQuery.isLoading || translatedStoriesQuery.isLoading ? (
								<StateNotice tone="loading" title={t('reader.translationLoadingTitle')} />
							) : null}
							{isTranslationJobRunning ? (
								<StateNotice tone="loading" title={t('reader.translationJobRunning')} />
							) : null}
							{currentTranslation ? (
								<div className="rounded-md border border-border bg-panel-raised p-5">
									<div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
										<div>
											<p className="text-xs text-text-subtle">
												{t('reader.translationMeta', {
													language: formatLanguage(currentTranslation.target_language, i18n.language, t),
												})}
											</p>
											<h2 className="mt-1 text-xl font-semibold text-text">{t('reader.translatedSourceContent')}</h2>
										</div>
										<StatusBadge status={currentTranslation.status} />
									</div>
									<StateNotice title={t('reader.translationStoriesUnavailableTitle')}>
										{t('reader.translationStoriesUnavailableBody')}
									</StateNotice>
									<div className="mt-4">
										<PlainMarkdown markdown={currentTranslation.content || t('reader.translationEmptyBody')} />
									</div>
								</div>
							) : !translationsQuery.isLoading && !isTranslationJobRunning ? (
								<StateNotice title={t('reader.translationEmptyTitle')}>{t('reader.translationEmptyBody')}</StateNotice>
							) : null}
						</div>
						<InspectorPanel title={t('reader.linkedContext')}>
							<InspectorSection title={t('reader.entityContext')}>
								<StateNotice title={t('reader.translationAnnotationsDisabledTitle')}>
									{t('reader.translationAnnotationsDisabledBody')}
								</StateNotice>
							</InspectorSection>
						</InspectorPanel>
					</div>
				)
			) : null}
			{contentMode === 'stories' && stories.length > 0 ? (
				<div className="grid min-h-[640px] lg:grid-cols-[250px_minmax(0,1fr)]">
					<StoryRail onSelect={onSelectStory} selectedStoryId={selectedStoryId} stories={stories} />
					<div className="grid min-w-0 gap-4 p-4 2xl:grid-cols-[minmax(0,1fr)_300px]">
						<div className="min-w-0 space-y-4">
							{selectedStory ? (
								<>
									<div className="space-y-3">
										<div className="flex flex-wrap items-start justify-between gap-3">
											<div className="min-w-0">
												<p className="text-xs text-text-subtle">
													{formatPageRange(selectedStory.page_start, selectedStory.page_end, t)}
												</p>
												<h2 className="mt-1 text-2xl font-semibold text-text">{selectedStory.title}</h2>
												{selectedStory.subtitle ? (
													<p className="mt-1 text-sm text-text-muted">{selectedStory.subtitle}</p>
												) : null}
											</div>
											<StatusBadge status={selectedStory.status} />
										</div>
									</div>
									<div className="rounded-md border border-border bg-panel-raised p-5">
										<AnnotatedMarkdown
											entities={selectedStory.entities}
											markdown={selectedStory.markdown}
											onSelectEntity={onSelectEntity}
											selectedEntityId={selectedEntity?.id}
										/>
									</div>
								</>
							) : (
								<StateNotice title={t('reader.noStorySelectedTitle')}>{t('reader.noStorySelectedBody')}</StateNotice>
							)}
						</div>
						<div className="space-y-4">
							<InspectorPanel title={t('reader.linkedContext')}>
								<InspectorSection title={t('reader.entityContext')}>
									<EntityContextPanel entity={selectedEntity} />
								</InspectorSection>
								<InspectorSection title={t('reader.evidenceSignals')}>
									<EvidenceSignals error={contradictionsError} isLoading={contradictionsIsLoading} signals={signals} />
								</InspectorSection>
							</InspectorPanel>
						</div>
					</div>
				</div>
			) : null}
		</section>
	);
}

function ProcessingBackground({
	error,
	isLoading,
	observability,
	onToggle,
	open,
	source,
}: {
	error: unknown;
	isLoading: boolean;
	observability?: ReturnType<typeof useDocumentObservability>['data'];
	onToggle: (open: boolean) => void;
	open: boolean;
	source?: DocumentDetailRecord;
}) {
	const { t } = useTranslation();
	const extractionPath = source?.quality?.recommended_path ?? source?.quality_hint?.recommended_path ?? null;
	const extractionRoute = formatExtractionRoute(extractionPath, t);

	return (
		<details className="panel p-4" onToggle={(event) => onToggle(event.currentTarget.open)} open={open}>
			<summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-text">
				<Workflow className="size-4 text-accent" />
				{t('reader.processingBackground')}
			</summary>
			<div className="mt-4 space-y-3">
				{isLoading ? <StateNotice tone="loading" title={t('reader.processingLoadingTitle')} /> : null}
				{error ? (
					<StateNotice
						tone="error"
						title={
							isApiUnavailableError(error) ? t('reader.processingUnavailableTitle') : t('reader.processingErrorTitle')
						}
					>
						{getErrorMessage(error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
				{observability ? (
					<>
						<div className="rounded-md border border-border bg-panel-raised p-3 text-sm text-text-muted">
							<p>
								{t('reader.extractionRoute', {
									route: extractionRoute,
								})}
							</p>
							{source ? (
								<div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
									<p>
										<span className="text-text-subtle">{t('reader.qualityTextCoverage')}: </span>
										{source.has_native_text ? t('reader.qualityTextPresent') : t('reader.qualityTextNotDetected')}
									</p>
									<p>
										<span className="text-text-subtle">{t('reader.qualityPageCoverage')}: </span>
										{formatPageCoverage(source.quality?.page_coverage ?? null, t)}
									</p>
									<p>
										<span className="text-text-subtle">{t('reader.qualityReadability')}: </span>
										{formatQualitySignal(source.quality?.text_readability_score, t)}
									</p>
									<p>
										<span className="text-text-subtle">{t('reader.qualityLanguageConfidence')}: </span>
										{formatQualitySignal(source.quality?.language_confidence, t)}
									</p>
								</div>
							) : null}
						</div>
						<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
							{observability.data.source.steps.map((step) => (
								<div className="rounded-md bg-field p-3" key={step.step}>
									<p className="truncate text-sm text-text">{formatPipelineStep(step.step, t)}</p>
									<div className="mt-2">
										<StatusBadge status={step.status} />
									</div>
									{step.error_message ? <p className="mt-2 text-xs text-danger">{step.error_message}</p> : null}
								</div>
							))}
						</div>
					</>
				) : null}
			</div>
		</details>
	);
}

export function SourceReaderPage() {
	const { sourceId } = useParams<{ sourceId: string }>();
	const [searchParams] = useSearchParams();
	const { t, i18n } = useTranslation();
	const isCompact = useCompactReader();
	const [viewMode, setViewMode] = useState<ReaderViewMode>(readInitialReaderMode);
	const [selectedStoryId, setSelectedStoryId] = useState<string | undefined>(searchParams.get('story') ?? undefined);
	const [selectedEntity, setSelectedEntity] = useState<EntityRecord | undefined>();
	const [targetLanguage, setTargetLanguage] = useState<string>(() =>
		defaultTargetForSourceLanguage(null, i18n.language, [...locales]),
	);
	const [targetLanguageTouched, setTargetLanguageTouched] = useState(false);
	const [processingOpen, setProcessingOpen] = useState(false);
	const [observabilityPolling, setObservabilityPolling] = useState(false);
	const [observabilityPollMs, setObservabilityPollMs] = useState(INITIAL_POLL_INTERVAL_MS);
	const [contentPollingPaused, setContentPollingPaused] = useState(false);
	const lastObservabilitySignatureRef = useRef('');
	const unchangedObservabilityCountRef = useRef(0);
	const observabilityQuery = useDocumentObservability(sourceId, {
		refetchInterval: observabilityPolling ? observabilityPollMs : false,
	});
	const activeProcessing = isProcessingActive(observabilityQuery.data);
	const processingRefetchInterval = activeProcessing && !contentPollingPaused ? CONTENT_POLL_INTERVAL_MS : false;
	const sourceQuery = useDocument(sourceId, { refetchInterval: processingRefetchInterval });
	const storiesQuery = useDocumentStories(sourceId, { refetchInterval: processingRefetchInterval });
	const layoutQuery = useDocumentLayout(sourceId, { refetchInterval: processingRefetchInterval });
	const pagesQuery = useDocumentPages(sourceId, { refetchInterval: processingRefetchInterval });
	const isOperator = useIsOperator();
	const contradictionsQuery = useContradictions({ status: 'all', limit: 100 }, isOperator);
	const runtimeConfigQuery = useRuntimeConfig();
	const deleteDocument = useDeleteDocument(sourceId);
	const restoreDocument = useRestoreDocument(sourceId);
	const translationConfig = runtimeConfigQuery.data?.data.translation;
	const targetLanguages = useMemo(
		() => (translationConfig?.enabled === false ? [] : (translationConfig?.supported_languages ?? [...locales])),
		[translationConfig?.enabled, translationConfig?.supported_languages],
	);
	const stories = storiesQuery.data?.data.stories ?? [];
	const selectedStory = stories.find((story) => story.id === selectedStoryId) ?? stories[0];
	const source = sourceQuery.data?.data ?? observabilityQuery.data?.data.source;
	const sourceLanguage = sourceQuery.data?.data.source_language ?? null;
	const storySourceLanguage = firstKnownStoryLanguage(stories);
	const pendingDeletion = restoreDocument.data ? undefined : deleteDocument.data;
	const effectiveViewMode = isCompact && viewMode === 'split' ? 'story' : viewMode;
	const pageCount = pagesQuery.data?.meta.count;
	const storySignals = selectedStory
		? (contradictionsQuery.data?.data ?? []).filter((record) => record.story_id === selectedStory.id)
		: [];
	const readerRateLimitError = [
		observabilityQuery.error,
		sourceQuery.error,
		storiesQuery.error,
		layoutQuery.error,
		pagesQuery.error,
	].find(isRateLimited);
	const readerRateLimited = Boolean(readerRateLimitError) || contentPollingPaused;

	useEffect(() => {
		setObservabilityPolling(activeProcessing);
	}, [activeProcessing]);

	useEffect(() => {
		if (!activeProcessing) {
			setObservabilityPollMs(INITIAL_POLL_INTERVAL_MS);
			unchangedObservabilityCountRef.current = 0;
			lastObservabilitySignatureRef.current = '';
			return;
		}
		const source = observabilityQuery.data?.data.source;
		const signature = source
			? JSON.stringify({
					job: observabilityQuery.data?.data.job?.status ?? null,
					progress: observabilityQuery.data?.data.progress ?? null,
					steps: source.steps.map((step) => [
						step.step,
						step.status,
						step.completed_at ?? null,
						step.error_message ?? null,
					]),
				})
			: '';
		const unchangedCount =
			signature && signature === lastObservabilitySignatureRef.current ? unchangedObservabilityCountRef.current + 1 : 0;
		unchangedObservabilityCountRef.current = unchangedCount;
		if (signature) {
			lastObservabilitySignatureRef.current = signature;
		}
		setObservabilityPollMs(getNextPollDelayMs({ error: observabilityQuery.error, unchangedCount }));
	}, [activeProcessing, observabilityQuery.data, observabilityQuery.error]);

	useEffect(() => {
		if (!readerRateLimitError) return;
		setContentPollingPaused(true);
		const timeout = window.setTimeout(() => setContentPollingPaused(false), getRetryAfterDelayMs(readerRateLimitError));
		return () => window.clearTimeout(timeout);
	}, [readerRateLimitError]);

	useEffect(() => {
		const linkedStoryId = searchParams.get('story');
		if (linkedStoryId && linkedStoryId !== selectedStoryId) {
			setSelectedStoryId(linkedStoryId);
			setSelectedEntity(undefined);
		}
	}, [searchParams, selectedStoryId]);

	useEffect(() => {
		if (stories.length > 0 && (!selectedStoryId || !stories.some((story) => story.id === selectedStoryId))) {
			setSelectedStoryId(stories[0].id);
			setSelectedEntity(undefined);
		}
	}, [selectedStoryId, stories]);

	useEffect(() => {
		if (typeof window === 'undefined') return;
		window.localStorage.setItem(READER_MODE_STORAGE_KEY, viewMode);
	}, [viewMode]);

	useEffect(() => {
		if (isCompact && viewMode === 'split') {
			setViewMode('story');
		}
	}, [isCompact, viewMode]);

	useEffect(() => {
		if (targetLanguages.length === 0) return;
		if (targetLanguageTouched && targetLanguages.includes(targetLanguage)) return;
		setTargetLanguage(
			defaultTargetForSourceLanguage(
				storySourceLanguage,
				i18n.language,
				targetLanguages,
				translationConfig?.default_target_language,
			),
		);
	}, [
		i18n.language,
		storySourceLanguage,
		targetLanguage,
		targetLanguageTouched,
		targetLanguages,
		translationConfig?.default_target_language,
	]);

	function handleStorySelection(storyId: string) {
		setSelectedStoryId(storyId);
		setSelectedEntity(undefined);
	}

	function deleteSource() {
		if (!sourceId) return;
		if (!window.confirm(t('reader.deleteConfirm', { document: source?.filename ?? sourceId }))) return;
		const reason = window.prompt(t('reader.deleteReasonPrompt'));
		if (!reason) return;
		const trimmedReason = reason.trim();
		if (trimmedReason.length < 3) {
			window.alert(t('reader.deleteReasonRequired'));
			return;
		}
		deleteDocument.mutate({ reason: trimmedReason });
	}

	function restoreSource() {
		if (!sourceId) return;
		restoreDocument.mutate();
	}

	if (!sourceId) {
		return (
			<div className="p-4 sm:p-6">
				<StateNotice tone="error" title={t('reader.missingSourceTitle')}>
					{t('reader.missingSourceBody')}
				</StateNotice>
			</div>
		);
	}

	return (
		<>
			<PageHeader
				actions={
					<>
						<Link
							className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field"
							to="/sources"
						>
							<ArrowLeft className="size-4" />
							{t('reader.backToSources')}
						</Link>
						<AddSourcesButton className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field">
							{t('reader.addSources')}
						</AddSourcesButton>
						<button
							className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field"
							onClick={() => {
								void sourceQuery.refetch();
								void storiesQuery.refetch();
								void layoutQuery.refetch();
								void pagesQuery.refetch();
								void observabilityQuery.refetch();
							}}
							type="button"
						>
							<RefreshCcw className="size-4" />
							{t('reader.refetchSource')}
						</button>
						<button
							className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field"
							onClick={() => setProcessingOpen(true)}
							type="button"
						>
							<Workflow className="size-4" />
							{t('reader.openProcessing')}
						</button>
						{isOperator ? (
							<button
								className="inline-flex h-9 items-center gap-2 rounded-md border border-danger/30 bg-panel px-3 text-sm text-danger transition-colors hover:bg-danger-soft disabled:opacity-60"
								disabled={deleteDocument.isPending || restoreDocument.isPending}
								onClick={deleteSource}
								type="button"
							>
								<Trash2 className="size-4" />
								{t('reader.deleteSource')}
							</button>
						) : null}
					</>
				}
				description={t('reader.description')}
				eyebrow={t('reader.eyebrow')}
				title={source?.filename ?? selectedStory?.title ?? t('reader.titleFallback')}
			/>

			<div className="space-y-4 p-4 sm:p-6">
				{readerRateLimited ? (
					<StateNotice title={t('reader.rateLimitedTitle')}>{t('reader.rateLimitedBody')}</StateNotice>
				) : null}
				{deleteDocument.error || restoreDocument.error ? (
					<StateNotice tone="error" title={t('reader.documentActionErrorTitle')}>
						{getErrorMessage(deleteDocument.error ?? restoreDocument.error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
				{pendingDeletion ? (
					<StateNotice title={t('reader.documentDeletedTitle')}>
						{t('reader.documentDeletedBody', {
							deadline: formatDateTime(pendingDeletion.data.deletion?.undo_deadline, i18n.language),
						})}
					</StateNotice>
				) : null}
				{restoreDocument.data ? (
					<StateNotice title={t('reader.documentRestoredTitle')}>{t('reader.documentRestoredBody')}</StateNotice>
				) : null}
				{pendingDeletion ? (
					<div className="rounded-md border border-border bg-panel p-3">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<p className="text-sm text-text-subtle">{t('reader.restoreAvailableBody')}</p>
							<button
								className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text transition-colors hover:bg-field disabled:opacity-60"
								disabled={restoreDocument.isPending}
								onClick={restoreSource}
								type="button"
							>
								{t('reader.restoreSource')}
							</button>
						</div>
						{sourceId ? <PurgeSource sourceId={sourceId} /> : null}
					</div>
				) : null}
				<Toolbar className="justify-between gap-3 rounded-md border border-border">
					<div className="inline-flex rounded-md border border-border bg-field p-0.5">
						{!isCompact ? (
							<ViewModeButton isActive={effectiveViewMode === 'split'} onClick={() => setViewMode('split')}>
								<SplitSquareHorizontal className="size-4" />
								{t('reader.viewSplit')}
							</ViewModeButton>
						) : null}
						<ViewModeButton isActive={effectiveViewMode === 'original'} onClick={() => setViewMode('original')}>
							<PanelLeft className="size-4" />
							{t('reader.viewOriginal')}
						</ViewModeButton>
						<ViewModeButton isActive={effectiveViewMode === 'story'} onClick={() => setViewMode('story')}>
							<PanelRight className="size-4" />
							{t('reader.viewStory')}
						</ViewModeButton>
					</div>
					{isCompact ? <span className="text-xs text-text-subtle">{t('reader.compactViewNote')}</span> : null}
				</Toolbar>

				<div
					className={cn(
						'grid gap-4',
						effectiveViewMode === 'split' && 'xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]',
					)}
				>
					{effectiveViewMode === 'split' || effectiveViewMode === 'original' ? (
						<OriginalPane
							layoutError={layoutQuery.error}
							layoutIsLoading={layoutQuery.isLoading}
							layoutText={layoutQuery.data}
							pageCount={pageCount}
							pagesError={pagesQuery.error}
							pagesIsLoading={pagesQuery.isLoading}
							sourceId={sourceId}
							sourceFilename={source?.filename}
							story={selectedStory}
						/>
					) : null}

					{effectiveViewMode === 'split' || effectiveViewMode === 'story' ? (
						<StoryPane
							activeProcessing={activeProcessing}
							contradictionsError={contradictionsQuery.error}
							contradictionsIsLoading={contradictionsQuery.isLoading}
							onSelectEntity={setSelectedEntity}
							onSelectStory={handleStorySelection}
							selectedEntity={selectedEntity}
							selectedStory={selectedStory}
							selectedStoryId={selectedStory?.id}
							setTargetLanguage={setTargetLanguage}
							setTargetLanguageTouched={setTargetLanguageTouched}
							signals={storySignals}
							sourceId={sourceId}
							sourceLanguage={storySourceLanguage ?? sourceLanguage}
							stories={stories}
							storiesError={storiesQuery.error}
							storiesIsLoading={storiesQuery.isLoading}
							targetLanguage={targetLanguage}
							targetLanguages={targetLanguages}
						/>
					) : null}
				</div>

				{sourceId && !pendingDeletion ? <SourceTrust sourceId={sourceId} /> : null}

				<ProcessingBackground
					error={observabilityQuery.error}
					isLoading={observabilityQuery.isLoading}
					observability={observabilityQuery.data}
					onToggle={setProcessingOpen}
					open={processingOpen}
					source={sourceQuery.data?.data}
				/>
			</div>
		</>
	);
}
