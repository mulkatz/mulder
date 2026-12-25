import { AnimatePresence } from 'framer-motion';
import { Component, lazy, type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, BrowserRouter as Router, Routes, useLocation } from 'react-router-dom';
import { AuthGate } from '@/app/AuthGate';
import { AppShell } from '@/components/AppShell';
import { PageTransition } from '@/components/PageTransition';
import { StateNotice } from '@/components/StateNotice';

const AcceptInvitationPage = lazy(() =>
	import('@/pages/AcceptInvitation').then((module) => ({ default: module.AcceptInvitationPage })),
);
const AddSourcesPage = lazy(() => import('@/pages/AddSources').then((module) => ({ default: module.AddSourcesPage })));
const AnalysisRunsPage = lazy(() =>
	import('@/pages/AnalysisRuns').then((module) => ({ default: module.AnalysisRunsPage })),
);
const ClaimsPage = lazy(() => import('@/pages/Claims').then((module) => ({ default: module.ClaimsPage })));
const ClustersPage = lazy(() => import('@/pages/Clusters').then((module) => ({ default: module.ClustersPage })));
const CollectionsPage = lazy(() =>
	import('@/pages/Collections').then((module) => ({ default: module.CollectionsPage })),
);
const DeletedSourcesPage = lazy(() =>
	import('@/pages/DeletedSources').then((module) => ({ default: module.DeletedSourcesPage })),
);
const DiscoveryPage = lazy(() => import('@/pages/Discovery').then((module) => ({ default: module.DiscoveryPage })));
const ContradictionsPage = lazy(() =>
	import('@/pages/Contradictions').then((module) => ({ default: module.ContradictionsPage })),
);
const EntitiesPage = lazy(() => import('@/pages/Entities').then((module) => ({ default: module.EntitiesPage })));
const EntityDetailPage = lazy(() =>
	import('@/pages/EntityDetail').then((module) => ({ default: module.EntityDetailPage })),
);
const EvidenceChainsPage = lazy(() =>
	import('@/pages/EvidenceChains').then((module) => ({ default: module.EvidenceChainsPage })),
);
const ExportsPage = lazy(() => import('@/pages/Exports').then((module) => ({ default: module.ExportsPage })));
const LoginPage = lazy(() => import('@/pages/Login').then((module) => ({ default: module.LoginPage })));
const KnowledgeMapPage = lazy(() =>
	import('@/pages/KnowledgeMap').then((module) => ({ default: module.KnowledgeMapPage })),
);
const MembersAccessPage = lazy(() =>
	import('@/pages/MembersAccess').then((module) => ({ default: module.MembersAccessPage })),
);
const OverviewPage = lazy(() => import('@/pages/Overview').then((module) => ({ default: module.OverviewPage })));
const ReviewQueuePage = lazy(() =>
	import('@/pages/ReviewQueue').then((module) => ({ default: module.ReviewQueuePage })),
);
const SearchPage = lazy(() => import('@/pages/Search').then((module) => ({ default: module.SearchPage })));
const SourceReliabilityPage = lazy(() =>
	import('@/pages/SourceReliability').then((module) => ({ default: module.SourceReliabilityPage })),
);
const SourceReaderPage = lazy(() =>
	import('@/pages/SourceReader').then((module) => ({ default: module.SourceReaderPage })),
);
const SourcesPage = lazy(() => import('@/pages/Sources').then((module) => ({ default: module.SourcesPage })));
const TaxonomyPage = lazy(() => import('@/pages/Taxonomy').then((module) => ({ default: module.TaxonomyPage })));

type RouteErrorBoundaryProps = {
	children: ReactNode;
	fallback: ReactNode;
	resetKey: string;
};

type RouteErrorBoundaryState = {
	hasError: boolean;
	resetKey: string;
};

class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
	state: RouteErrorBoundaryState = {
		hasError: false,
		resetKey: this.props.resetKey,
	};

	static getDerivedStateFromError(): Partial<RouteErrorBoundaryState> {
		return { hasError: true };
	}

	static getDerivedStateFromProps(
		props: RouteErrorBoundaryProps,
		state: RouteErrorBoundaryState,
	): Partial<RouteErrorBoundaryState> | null {
		if (props.resetKey !== state.resetKey) {
			return { hasError: false, resetKey: props.resetKey };
		}

		return null;
	}

	render() {
		if (this.state.hasError) {
			return this.props.fallback;
		}

		return this.props.children;
	}
}

function RouteLoadingNotice() {
	const { t } = useTranslation();

	return (
		<div className="mx-auto mt-10 w-full max-w-sm px-4">
			<StateNotice tone="loading" title={t('common.loading')} />
		</div>
	);
}

function RouteLoadErrorNotice() {
	const { t } = useTranslation();

	return (
		<div className="mx-auto mt-10 w-full max-w-sm px-4">
			<StateNotice tone="error" title={t('common.routeLoadErrorTitle')}>
				<p>{t('common.routeLoadErrorBody')}</p>
				<button
					className="mt-3 inline-flex h-8 items-center rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field"
					onClick={() => window.location.reload()}
					type="button"
				>
					{t('common.refresh')}
				</button>
			</StateNotice>
		</div>
	);
}

function withPageTransition(page: ReactNode, resetKey: string) {
	return (
		<PageTransition>
			<RouteErrorBoundary fallback={<RouteLoadErrorNotice />} resetKey={resetKey}>
				<Suspense fallback={<RouteLoadingNotice />}>{page}</Suspense>
			</RouteErrorBoundary>
		</PageTransition>
	);
}

function AppRoutes() {
	const location = useLocation();

	return (
		<AnimatePresence mode="wait">
			<Routes location={location} key={location.pathname}>
				<Route path="/login" element={withPageTransition(<LoginPage />, location.pathname)} />
				<Route
					path="/auth/invitations/:token"
					element={withPageTransition(<AcceptInvitationPage />, location.pathname)}
				/>
				<Route element={<AuthGate />}>
					<Route element={<AppShell />}>
						<Route index element={withPageTransition(<OverviewPage />, location.pathname)} />
						<Route path="/runs" element={withPageTransition(<AnalysisRunsPage />, location.pathname)} />
						<Route path="/search" element={withPageTransition(<SearchPage />, location.pathname)} />
						<Route path="/review" element={withPageTransition(<ReviewQueuePage />, location.pathname)} />
						<Route path="/claims" element={withPageTransition(<ClaimsPage />, location.pathname)} />
						<Route path="/evidence" element={withPageTransition(<ContradictionsPage />, location.pathname)} />
						<Route
							path="/evidence/reliability"
							element={withPageTransition(<SourceReliabilityPage />, location.pathname)}
						/>
						<Route path="/evidence/chains" element={withPageTransition(<EvidenceChainsPage />, location.pathname)} />
						<Route path="/evidence/clusters" element={withPageTransition(<ClustersPage />, location.pathname)} />
						<Route path="/entities" element={withPageTransition(<EntitiesPage />, location.pathname)} />
						<Route path="/map" element={withPageTransition(<KnowledgeMapPage />, location.pathname)} />
						<Route path="/entities/:entityId" element={withPageTransition(<EntityDetailPage />, location.pathname)} />
						<Route path="/collections" element={withPageTransition(<CollectionsPage />, location.pathname)} />
						<Route path="/discovery" element={withPageTransition(<DiscoveryPage />, location.pathname)} />
						<Route path="/taxonomy" element={withPageTransition(<TaxonomyPage />, location.pathname)} />
						<Route path="/exports" element={withPageTransition(<ExportsPage />, location.pathname)} />
						<Route path="/admin/members" element={withPageTransition(<MembersAccessPage />, location.pathname)} />
						<Route path="/sources" element={withPageTransition(<SourcesPage />, location.pathname)} />
						<Route path="/sources/add" element={withPageTransition(<AddSourcesPage />, location.pathname)} />
						<Route path="/sources/deleted" element={withPageTransition(<DeletedSourcesPage />, location.pathname)} />
						<Route path="/sources/:sourceId" element={withPageTransition(<SourceReaderPage />, location.pathname)} />
					</Route>
				</Route>
				<Route path="*" element={<Navigate replace to="/" />} />
			</Routes>
		</AnimatePresence>
	);
}

export function App() {
	return (
		<Router>
			<AppRoutes />
		</Router>
	);
}
