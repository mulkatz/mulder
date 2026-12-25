/**
 * Repository barrel export.
 *
 * @see docs/specs/14_source_repository.spec.md §4.4
 * @see docs/specs/22_story_repository.spec.md §4.2
 * @see docs/specs/24_entity_alias_repositories.spec.md §4.6
 * @see docs/specs/25_edge_repository.spec.md §4.4
 * @see docs/specs/27_taxonomy_normalization.spec.md §4.5
 * @see docs/specs/32_embedding_wrapper_semantic_chunker_chunk_repository.spec.md §4.5
 */

export {
	findAccessRoleById,
	listAccessRoles,
	upsertAccessRole,
} from './access-role.repository.js';
export type {
	PersistedAccessRole,
	UpsertAccessRoleInput,
} from './access-role.types.js';
export type { ArtifactProvenance, ArtifactProvenanceInput } from './artifact-provenance.js';
export {
	mapArtifactProvenanceFromDb,
	mapArtifactProvenanceToDb,
	mergeArtifactProvenanceSql,
	normalizeArtifactProvenance,
	provenanceForSource,
	stringifyArtifactProvenance,
} from './artifact-provenance.js';
export {
	createMonthlyBudgetReservation,
	finalizeMonthlyBudgetReservation,
	findLatestMonthlyBudgetReservationForSource,
	findMonthlyBudgetReservationByRunId,
	summarizeMonthlyBudgetReservations,
} from './budget-reservation.repository.js';
export type {
	CreateMonthlyBudgetReservationInput,
	FinalizeMonthlyBudgetReservationInput,
	MonthlyBudgetReservation,
	MonthlyBudgetReservationStatus,
	MonthlyBudgetSummary,
} from './budget-reservation.types.js';
export {
	countChunks,
	createChunk,
	createChunks,
	deleteChunksBySourceId,
	deleteChunksByStoryId,
	findChunkById,
	findChunksBySourceId,
	findChunksByStoryId,
	searchByFts,
	searchByVector,
	searchByVectorWithEfSearch,
	updateChunkEmbedding,
} from './chunk.repository.js';
export type {
	Chunk,
	ChunkFilter,
	ChunkRow,
	CreateChunkInput,
	FtsSearchResult,
	VectorSearchResult,
} from './chunk.types.js';
export {
	countTaxonomyMappings,
	findClassificationCategory,
	findClassificationTaxonomy,
	findTaxonomyMapping,
	listClassificationCategories,
	listClassificationTaxonomies,
	listTaxonomyMappings,
	resolveTaxonomyMappings,
	upsertClassificationCategory,
	upsertClassificationTaxonomy,
	upsertTaxonomyMapping,
} from './classification-harmonization.repository.js';
export type {
	ClassificationCategory,
	ClassificationCategoryListOptions,
	ClassificationCategoryRef,
	ClassificationCategoryStatus,
	ClassificationTaxonomy,
	ClassificationTaxonomyListOptions,
	ClassificationTaxonomyStatus,
	ResolveTaxonomyMappingsOptions,
	TaxonomyMapping,
	TaxonomyMappingAuthor,
	TaxonomyMappingDirection,
	TaxonomyMappingListOptions,
	TaxonomyMappingReviewStatus,
	TaxonomyMappingSimilarityEvidence,
	TaxonomyMappingSimilarityScore,
	TaxonomyMappingType,
	TaxonomyMappingView,
	UpsertClassificationCategoryInput,
	UpsertClassificationTaxonomyInput,
	UpsertTaxonomyMappingInput,
} from './classification-harmonization.types.js';
export {
	addCollectionTags,
	createCollection,
	findCollectionById,
	findCollectionByName,
	listCollections,
	normalizeCollectionTags,
	removeCollectionTags,
	resolveCollectionForIngest,
	setCollectionTags,
	summarizeCollection,
	updateCollection,
	upsertArchiveMirrorCollection,
} from './collection.repository.js';
export type {
	Collection,
	CollectionDefaults,
	CollectionInput,
	CollectionListOptions,
	CollectionSummary,
	CollectionType,
	CollectionUpdateInput,
	CollectionVisibility,
	ResolveCollectionForIngestInput,
} from './collection.types.js';
export {
	createConflictNode,
	deleteConflictNodesForStory,
	findConflictNodeById,
	findConflictNodeByLegacyEdgeId,
	listConflictInvolvementBySource,
	listConflictNodes,
	listOpenConflictNodes,
	resolveConflictNode,
} from './conflict-node.repository.js';
export type {
	ConflictAssertion,
	ConflictDetectionMethod,
	ConflictInvolvementBySource,
	ConflictNode,
	ConflictNodeListOptions,
	ConflictParticipantRole,
	ConflictResolution,
	ConflictResolutionStatus,
	ConflictSeverity,
	ConflictType,
	CreateConflictAssertionInput,
	CreateConflictNodeInput,
	ResolutionType,
	ResolveConflictNodeInput,
} from './conflict-node.types.js';
export type {
	DocumentBlob,
	DocumentBlobIntegrityStatus,
	DocumentBlobStorageClass,
	DocumentBlobStorageStatus,
	UpsertDocumentBlobInput,
} from './document-blob.repository.js';
export {
	findDocumentBlobByHash,
	upsertDocumentBlob,
} from './document-blob.repository.js';
export {
	createDocumentQualityAssessment,
	findDocumentQualityAssessmentById,
	findLatestDocumentQualityAssessment,
	listDocumentQualityAssessmentsForSource,
	normalizeDocumentQualityDimensions,
	normalizeDocumentQualitySignals,
} from './document-quality.repository.js';
export type {
	CompactDocumentQualitySummary,
	CreateDocumentQualityAssessmentInput,
	DocumentOverallQuality,
	DocumentQualityAssessment,
	DocumentQualityAssessmentMethod,
	DocumentQualityDimensions,
	DocumentQualityOverride,
	DocumentQualitySignals,
	DocumentStructureType,
	ExtractionPath,
} from './document-quality.types.js';
export type { EdgeTypePageFilter } from './edge.repository.js';
export {
	countEdges,
	countEdgesByTypes,
	createEdge,
	deleteEdge,
	deleteEdgesBySourceId,
	deleteEdgesByStoryId,
	deleteGraphDerivedEdgesBySourceId,
	findAllEdges,
	findAllEdgesByTypes,
	findEdgeById,
	findEdgesBetweenEntities,
	findEdgesByEntityId,
	findEdgesBySourceEntityId,
	findEdgesByStoryId,
	findEdgesByTargetEntityId,
	findEdgesByType,
	updateEdge,
	upsertEdge,
} from './edge.repository.js';
export type {
	CreateEdgeInput,
	EdgeFilter,
	EdgeType,
	EntityEdge,
	UpdateEdgeInput,
} from './edge.types.js';
export type { AttributeCandidate, EmbeddingCandidate, EntityCorroborationStats } from './entity.repository.js';
export {
	countEntities,
	countEntitiesByType,
	createEntity,
	deleteEntitiesBySourceId,
	deleteEntity,
	findAllEntities,
	findCandidatesByAttributes,
	findCandidatesByEmbedding,
	findEntitiesByCanonicalId,
	findEntitiesByType,
	findEntityById,
	getEntityCorroborationStats,
	mergeEntities,
	updateEntity,
	updateEntityEmbedding,
	upsertEntityByNameType,
} from './entity.repository.js';
export type {
	CreateEntityAliasInput,
	CreateEntityInput,
	Entity,
	EntityAlias,
	EntityFilter,
	EntityGrounding,
	GroundingCoordinates,
	LinkStoryEntityInput,
	MergeEntitiesResult,
	StoryEntity,
	StoryEntityWithEntity,
	StoryEntityWithStory,
	TaxonomyStatus,
	UpdateEntityInput,
	UpsertEntityGroundingInput,
} from './entity.types.js';
export {
	createEntityAlias,
	deleteAliasesByEntityId,
	deleteEntityAlias,
	findAliasesByEntityId,
	findEntityByAlias,
} from './entity-alias.repository.js';
export {
	applyGroundingToEntity,
	findEntityGroundingByEntityId,
	persistEntityGroundingResult,
	upsertEntityGrounding,
} from './entity-grounding.repository.js';
export type { CreateEvidenceChainInput, EvidenceChain } from './evidence-chain.repository.js';
export {
	countEvidenceChains,
	countEvidenceChainsByThesis,
	countEvidenceTheses,
	createEvidenceChains,
	deleteEvidenceChainsByThesis,
	findAllEvidenceChains,
	findEvidenceChainsByThesis,
} from './evidence-chain.repository.js';
export type { GraphOverview, GraphOverviewEdge, GraphOverviewNode } from './graph-overview.repository.js';
export { findGraphOverview } from './graph-overview.repository.js';
export type { GraphTraversalResult } from './graph-traversal.repository.js';
export { traverseGraph } from './graph-traversal.repository.js';
export {
	createArchive,
	findAcquisitionContextById,
	findArchiveById,
	findOriginalSourceForContext,
	listAcquisitionContextsForBlob,
	listAcquisitionContextsForSource,
	listArchiveLocationsForBlob,
	listArchives,
	listCustodyChainForContext,
	markAcquisitionContextsForSourceDeleted,
	recordAcquisitionContext,
	recordArchiveLocation,
	recordCustodyStep,
	recordIngestProvenance,
	recordIngestProvenanceInTransaction,
	recordOriginalSource,
	replaceCustodyChain,
	restoreAcquisitionContextsForSource,
	upsertArchive,
} from './ingest-provenance.repository.js';
export type {
	AcquisitionChannel,
	AcquisitionContext,
	AcquisitionContextInput,
	AcquisitionContextStatus,
	Archive,
	ArchiveCompleteness,
	ArchiveInput,
	ArchiveLocation,
	ArchiveLocationInput,
	ArchiveSourceStatus,
	ArchiveStatus,
	ArchiveType,
	AuthenticityStatus,
	CustodyAction,
	CustodyHolderType,
	CustodyStep,
	CustodyStepInput,
	IngestProvenanceBundle,
	OriginalSource,
	OriginalSourceInput,
	OriginalSourceType,
	PathSegment,
	PathSegmentType,
	PhysicalLocation,
	RecordIngestProvenanceInput,
	SubmittedBy,
	SubmittedByType,
} from './ingest-provenance.types.js';
export {
	createIntakeEnrichmentSuggestion,
	findIntakeEnrichmentSuggestionById,
} from './intake-enrichment.repository.js';
export type {
	CreateIntakeEnrichmentSuggestionInput,
	IntakeEnrichmentSuggestion,
} from './intake-enrichment.types.js';
export {
	countJobs,
	dequeueJob,
	enqueueJob,
	findDeadLetterJobs,
	findJobById,
	findJobs,
	markJobCompleted,
	markJobDeadLetter,
	markJobFailed,
	mergeJobPayload,
	reapRunningJobs,
	resetDeadLetterJobs,
} from './job.repository.js';
export type {
	DeadLetterRetryFilter,
	DeadLetterRetryResult,
	DequeueJobResult,
	EnqueueJobInput,
	Job,
	JobClaim,
	JobFilter,
	JobPayload,
	JobStatus,
	ReapJobsResult,
} from './job.types.js';
export {
	deleteKnowledgeAssertionsForStory,
	listKnowledgeAssertionsForSource,
	listKnowledgeAssertionsForStory,
	normalizeConfidenceMetadata,
	upsertKnowledgeAssertion,
} from './knowledge-assertion.repository.js';
export type {
	AssertionType,
	ClassificationProvenance,
	ConfidenceMetadata,
	KnowledgeAssertion,
	ListKnowledgeAssertionsInput,
	UpsertKnowledgeAssertionInput,
} from './knowledge-assertion.types.js';
export type { PipelineStep } from './pipeline-reset.js';
export { gcOrphanedEntities, resetPipelineStep } from './pipeline-reset.js';
export {
	countPipelineRunSourcesByStatus,
	createPipelineRun,
	finalizePipelineRun,
	findLatestPipelineRun,
	findLatestPipelineRunSourceForSource,
	findPipelineRunById,
	findPipelineRunSourceById,
	findPipelineRunSourcesByRunId,
	markPipelineRunRunning,
	upsertPipelineRunSource,
} from './pipeline-run.repository.js';
export type {
	CreatePipelineRunInput,
	PipelineRun,
	PipelineRunSource,
	PipelineRunSourceStatus,
	PipelineRunStatus,
	UpsertPipelineRunSourceInput,
} from './pipeline-run.types.js';
export {
	autoApproveDueReviewArtifacts,
	findReviewableArtifactById,
	findReviewableArtifactBySubject,
	listReviewableArtifacts,
	listReviewEvents,
	listReviewQueueArtifacts,
	listReviewQueues,
	purgeReviewArtifactsForSource,
	recordReviewEvent,
	restoreReviewArtifactsForSource,
	softDeleteReviewArtifactsForSource,
	upsertReviewableArtifact,
	upsertReviewQueue,
} from './review-workflow.repository.js';
export type {
	AutoApproveDueReviewArtifactsOptions,
	AutoApproveDueReviewArtifactsResult,
	RecordReviewEventInput,
	ReviewAction,
	ReviewArtifactType,
	ReviewableArtifact,
	ReviewableArtifactFindOptions,
	ReviewableArtifactListOptions,
	ReviewConfidence,
	ReviewCreatedBy,
	ReviewEvent,
	ReviewEventListOptions,
	ReviewJsonObject,
	ReviewQueue,
	ReviewQueueArtifactListOptions,
	ReviewQueueListOptions,
	ReviewStatus,
	UpsertReviewableArtifactInput,
	UpsertReviewQueueInput,
} from './review-workflow.types.js';
export {
	countSimilarEntities,
	deleteSimilarityResultsForEntity,
	findSimilarityByPair,
	listSimilarEntities,
	normalizeSharedEntityIds,
	upsertSimilarityResult,
} from './similarity.repository.js';
export type {
	AutoDiscoveryResult,
	CoreSimilarityDimensions,
	DeleteSimilarityResultsForEntityOptions,
	DomainSimilarityDimension,
	ListSimilarEntitiesOptions,
	SimilarityCacheRecord,
	SimilarityCoreDimension,
	SimilarityDimensionScore,
	SimilarityDomainDimensionSource,
	SimilarityPairOptions,
	SimilarityResult,
	SimilarityScoreStatus,
	UpsertSimilarityResultInput,
} from './similarity.types.js';
export type { SourceReliabilityFilter } from './source.repository.js';
export {
	countScoredSources,
	countSources,
	countSourcesByStatus,
	createSource,
	deleteSource,
	deleteSourceStep,
	findAllSources,
	findScoredSources,
	findSourceByCrossFormatDedupKey,
	findSourceByHash,
	findSourceById,
	findSourceStep,
	findSourceSteps,
	findSourcesWithFailedSteps,
	findSourcesWithSteps,
	updateSource,
	updateSourceSensitivityFromArtifacts,
	updateSourceStatus,
	upsertSourceStep,
} from './source.repository.js';
export type {
	CreateSourceInput,
	FailedSourceInfo,
	PersistedSource,
	Source,
	SourceFilter,
	SourceFormatMetadata,
	SourceStatus,
	SourceStep,
	SourceStepStatus,
	SourceType,
	SourceWithSteps,
	SourceWithStepsFilter,
	UpdateSourceInput,
	UpsertSourceStepInput,
} from './source.types.js';
export {
	countSourceCredibilityProfiles,
	findSourceCredibilityProfileBySourceId,
	listSourceCredibilityProfiles,
	upsertSourceCredibilityProfile,
} from './source-credibility.repository.js';
export type {
	CredibilityDimension,
	CredibilityProfileAuthor,
	CredibilityReviewStatus,
	CredibilitySourceType,
	SourceCredibilityProfile,
	SourceCredibilityProfileListOptions,
	UpsertCredibilityDimensionInput,
	UpsertSourceCredibilityProfileInput,
} from './source-credibility.types.js';
export {
	findSourceDeletionForSource,
	listAuditEventsForSource,
	listDeletedSources,
	listSourceDeletions,
	planSourcePurge,
	purgeSource,
	restoreSource,
	softDeleteSource,
} from './source-rollback.repository.js';
export type {
	AuditLogEvent,
	DeletedSource,
	PurgeSourceInput,
	RestoreSourceInput,
	SoftDeleteSourceInput,
	SourceDeletion,
	SourceDeletionState,
	SourceDeletionStatus,
	SourcePurgeEffects,
	SourcePurgePlan,
	SourcePurgeReport,
	SourcePurgeSubsystemCount,
	SourceRollbackOrphanHandling,
} from './source-rollback.types.js';
export type {
	ClusterableEntityEvent,
	CreateSpatioTemporalClusterInput,
	SpatialEntityEventPair,
	SpatioTemporalCluster,
	SpatioTemporalClusterFilter,
	SpatioTemporalClusterType,
} from './spatio-temporal-cluster.repository.js';
export {
	countSpatioTemporalClusters,
	createSpatioTemporalClusters,
	deleteAllSpatioTemporalClusters,
	findAllSpatioTemporalClusters,
	findSpatialEntityEventPairs,
	loadClusterableEntityEvents,
	replaceSpatioTemporalClustersSnapshot,
} from './spatio-temporal-cluster.repository.js';
export {
	countStories,
	countStoriesByStatus,
	createStory,
	deleteStoriesBySourceId,
	deleteStory,
	findAllStories,
	findStoriesBySourceId,
	findStoryById,
	updateStory,
	updateStorySensitivityFromArtifacts,
	updateStoryStatus,
} from './story.repository.js';
export type {
	CreateStoryInput,
	Story,
	StoryFilter,
	StoryStatus,
	UpdateStoryInput,
} from './story.types.js';
export {
	deleteStoryEntitiesBySourceId,
	deleteStoryEntitiesByStoryId,
	findEntitiesByStoryId,
	findStoriesByEntityId,
	linkStoryEntity,
	unlinkStoryEntity,
} from './story-entity.repository.js';
export type { ApplyTaxonomyChangesInput } from './taxonomy.repository.js';
export {
	applyTaxonomyChanges,
	countProcessedSources,
	countTaxonomyEntries,
	createTaxonomyEntry,
	deleteAutoTaxonomyEntries,
	deleteTaxonomyEntry,
	findAllTaxonomyEntries,
	findAllTaxonomyEntriesUnpaginated,
	findTaxonomyEntryById,
	findTaxonomyEntryByName,
	searchTaxonomyBySimilarity,
	updateTaxonomyEntry,
} from './taxonomy.repository.js';
export type {
	CreateTaxonomyEntryInput,
	NormalizationResult,
	TaxonomyEntry,
	TaxonomyEntryStatus,
	TaxonomyFilter,
	TaxonomySimilarityMatch,
	UpdateTaxonomyEntryInput,
} from './taxonomy.types.js';
export {
	countExternalCorrelations,
	countSpatiotemporalHotspotClusters,
	countTemporalAnomalyClusters,
	findExternalCorrelation,
	findSpatiotemporalHotspotCluster,
	findTemporalAnomalyCluster,
	listExternalCorrelations,
	listSpatiotemporalHotspotClusters,
	listTemporalAnomalyClusters,
	loadTemporalPatternEntityEvents,
	replaceExternalCorrelationSnapshot,
	replaceTemporalPatternSnapshot,
} from './temporal-pattern.repository.js';
export type {
	CreateExternalCorrelationInput,
	CreateSpatiotemporalHotspotClusterInput,
	CreateTemporalAnomalyClusterInput,
	ExternalCorrelation,
	ExternalCorrelationListOptions,
	ExternalCorrelationMethod,
	HotspotPersistence,
	ReplaceExternalCorrelationSnapshotInput,
	ReplaceExternalCorrelationSnapshotResult,
	ReplaceTemporalPatternSnapshotInput,
	ReplaceTemporalPatternSnapshotResult,
	SpatiotemporalHotspotCluster,
	SpatiotemporalHotspotClusterListOptions,
	SpatiotemporalHotspotType,
	TemporalAnomalyCluster,
	TemporalAnomalyClusterListOptions,
	TemporalAnomalyType,
	TemporalPatternEntityEvent,
	TemporalPatternFindOptions,
	TemporalPatternListOptions,
	TemporalPatternReviewStatus,
	TemporalPatternSignalStrength,
} from './temporal-pattern.types.js';
export {
	createCurrentTranslatedDocument,
	deleteTranslatedDocumentsForSource,
	findCurrentTranslatedDocument,
	listTranslatedDocumentsForSource,
	markTranslatedDocumentsStaleForSource,
} from './translated-document.repository.js';
export type {
	CreateCurrentTranslatedDocumentInput,
	ListTranslatedDocumentsOptions,
	TranslatedDocument,
	TranslationOutputFormat,
	TranslationPipelinePath,
	TranslationStatus,
} from './translated-document.types.js';
export {
	countTranslatedStoriesForTranslation,
	createTranslatedStoryBundle,
	listTranslatedStoriesForTranslation,
} from './translated-story.repository.js';
export type {
	CreateTranslatedStoryBundleInput,
	CreateTranslatedStoryInput,
	CreateTranslatedStoryMentionInput,
	TranslatedMentionMethod,
	TranslatedStory,
	TranslatedStoryEntityMention,
} from './translated-story.types.js';
export type {
	RecordUrlHostLifecycleInput,
	RecordUrlLifecycleFetchInput,
	UrlHostLifecycle,
	UrlLifecycle,
	UrlLifecycleChangeKind,
} from './url-lifecycle.repository.js';
export {
	findUrlHostLifecycleByHost,
	findUrlLifecycleBySourceId,
	recordUrlHostLifecycle,
	recordUrlLifecycleFetch,
} from './url-lifecycle.repository.js';
