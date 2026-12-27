/**
 * Core domain types for BARGONJ (بارگُنج).
 * Designed cleanly so later phases can map directly to Cloud Firestore collections.
 */

export type NavSectionId =
  | 'home'
  | 'learning'
  | 'achievements'
  | 'products'
  | 'games'
  | 'competitions'
  | 'profile'
  | 'admin';

export type UserRole = 'employee' | 'content_manager' | 'admin';

export type AdminTabId =
  | 'overview'
  | 'products'
  | 'questions'
  | 'learning'
  | 'review'
  | 'categories'
  | 'gamification'
  | 'competitions'
  | 'firebase'
  | 'qa'
  | 'activity';

export type NumeralLocale = 'fa' | 'en';

export type ProductCategoryId =
  | 'yogurt'
  | 'cheese'
  | 'milk'
  | 'cream_dairy_fat'
  | 'ice_cream'
  | 'confectionery'
  | 'bread'
  | 'other';

export type ContentStatus = 'Draft' | 'Pending Review' | 'Approved' | 'Published' | 'Archived';

export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'select_all'
  | 'matching'
  | 'fill_blank';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type ProductSortMode = 'default' | 'recent';

export type LearningStatus = 'reviewed' | 'in_progress' | 'new';

export type GameFocusId = 'ingredients' | 'brand_comparison' | 'selling_points';

export type DepartmentId = 'all' | 'sales' | 'marketing' | 'quality' | 'distribution';

export interface ProductCategory {
  id: ProductCategoryId;
  titleFa: string;
  titleEn: string;
  description: string;
  image?: string;
  accentTone: 'crimson' | 'orange' | 'success' | 'neutral';
  iconName:
    | 'yogurt'
    | 'cheese'
    | 'milk'
    | 'cream'
    | 'ice_cream'
    | 'confectionery'
    | 'bread'
    | 'other';
}

export interface NutritionalInfoItem {
  label: string;
  value: string;
  note?: string;
}

export interface RelatedLearningMaterial {
  id: string;
  title: string;
  typeLabel: string;
  durationMinutes: number;
  summary: string;
  targetSection?: NavSectionId;
  targetGameId?: string;
}

export interface VersionHistoryEntry {
  id: string;
  version: number;
  timestamp: string;
  author: string;
  role: UserRole;
  summary: string;
  statusAfter: ContentStatus;
}

/**
 * Centralized Product model (Firestore-ready, Phase 3 workflow-enabled).
 */
export interface Product {
  id: string;
  name: string;
  category: ProductCategoryId;
  image?: string;
  shortDescription: string;
  description: string;
  features: string[];
  ingredients?: string[];
  nutritionalInformation?: NutritionalInfoItem[];
  storageConditions?: string;
  isNew: boolean;
  dateAdded: string;
  relatedProducts: string[];
  contentStatus: ContentStatus;
  // Additional BARGONJ presentation & learning metadata
  nameEn: string;
  brandFa: string;
  brandEn: string;
  skuCode: string;
  accentTone: 'crimson' | 'orange' | 'success' | 'neutral';
  servingSize?: string;
  shelfLife?: string;
  sellingPoints: string[];
  relatedLearningMaterials: RelatedLearningMaterial[];
  estimatedReadMinutes: number;
  rewardCoins: number;
  rewardXp: number;
  lastUpdated: string;
  // Phase 3 editorial & audit metadata
  isDemoContent?: boolean;
  reviewComment?: string;
  needsResubmission?: boolean;
  updatedBy?: string;
  author?: string;
  reviewedBy?: string;
  version?: number;
  versionHistory?: VersionHistoryEntry[];
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface MatchingPair {
  id: string;
  prompt: string;
  match: string;
}

/**
 * Centralized Phase 3 Question Bank model (Firestore-ready).
 */
export interface Question {
  id: string;
  questionText: string;
  questionType: QuestionType;
  relatedProductId: string;
  relatedCategory: ProductCategoryId;
  difficulty: DifficultyLevel;
  options: QuestionOption[];
  /** For multiple_choice: single option ID. For true_false: 'true' | 'false'. For fill_blank: accepted text answer. */
  correctAnswer: string;
  /** For select_all: list of correct option IDs. */
  correctOptionIds?: string[];
  /** For matching: pairs of prompt and correct target item. */
  matchingPairs?: MatchingPair[];
  explanation: string;
  educationalObjective: string;
  contentSource: string;
  sourceVerified: boolean;
  contentStatus: ContentStatus;
  author: string;
  lastUpdated: string;
  isDemoContent: boolean;
  reviewComment?: string;
  needsResubmission?: boolean;
  reviewedBy?: string;
  version: number;
  versionHistory: VersionHistoryEntry[];
}

export interface LearningMaterial {
  id: string;
  title: string;
  shortDescription: string;
  mainContent: string;
  relatedProductId: string;
  category: ProductCategoryId;
  mediaType: 'none' | 'image' | 'video';
  mediaUrl?: string;
  estimatedReadMinutes: number;
  learningObjectives: string[];
  contentStatus: ContentStatus;
  author: string;
  lastUpdated: string;
  isDemoContent: boolean;
  reviewComment?: string;
  needsResubmission?: boolean;
  version: number;
  versionHistory: VersionHistoryEntry[];
}

export type ActivityEntityType =
  | 'product'
  | 'question'
  | 'learning'
  | 'category'
  | 'gamification'
  | 'competition'
  | 'settings';

export type ActivityActionType =
  | 'created'
  | 'updated'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'published'
  | 'archived'
  | 'duplicated'
  | 'adjusted'
  | 'role_changed';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  entityType: ActivityEntityType;
  entityId: string;
  entityTitle: string;
  action: ActivityActionType;
  note: string;
}

export interface ContentStoreState {
  categories: ProductCategory[];
  products: Product[];
  questions: Question[];
  learningMaterials: LearningMaterial[];
  activityLog: ActivityLogEntry[];
  activeRole: UserRole;
  /** Tracks settings toggle prepared for future backend enforcement. */
  requireSourceVerification: boolean;
  /** Phase 6 configurable gamification rules, levels, badges, missions, and reward catalog. */
  gamificationConfig: GamificationConfig;
  /** Phase 7 competitions, campaigns, teams, ranking rules, and league config. */
  competitionStore: CompetitionStoreState;
}

export interface DailyChallengeOption {
  id: string;
  text: string;
}

export interface DailyChallenge {
  id: string;
  dateLabel: string;
  title: string;
  topicFa: string;
  estimatedMinutes: number;
  question: string;
  options: DailyChallengeOption[];
  correctOptionId: string;
  explanation: string;
  rewardCoins: number;
  rewardXp: number;
  relatedProductId: string;
}

export interface LearningActivity {
  id: string;
  title: string;
  description: string;
  categoryLabel: string;
  durationMinutes: number;
  rewardCoins: number;
  actionLabel: string;
  targetSection: NavSectionId;
  targetProductId?: string;
  targetCategoryId?: ProductCategoryId;
  priority: 'primary' | 'secondary';
}

export interface GameModule {
  id: string;
  titleFa: string;
  titleEn: string;
  focusId: GameFocusId;
  focusLabel: string;
  shortDescription: string;
  learningObjective: string;
  estimatedMinutes: number;
  formatLabel: string;
  plannedRewardRange: string;
  phaseLabel: string;
  rulesSummary: string[];
  iconName: 'layers' | 'scale' | 'compass' | 'sparkles';
}

export interface Campaign {
  id: string;
  titleFa: string;
  subtitle: string;
  status: 'active' | 'upcoming';
  statusLabel: string;
  timeframeLabel: string;
  description: string;
  rewardSummary: string;
  targetCategoryId?: ProductCategoryId;
  imageUrl?: string;
  participationRules: string[];
  milestones: string[];
}

export interface LeaderboardEntry {
  id: string;
  rank: number;
  name: string;
  roleTitle: string;
  departmentId: Exclude<DepartmentId, 'all'>;
  departmentLabel: string;
  level: number;
  points: number;
  soliCoins: number;
  reviewedCount: number;
  isCurrentUser?: boolean;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  requirementLabel: string;
  iconName: 'book' | 'award' | 'target' | 'shield';
  unlockThreshold: number;
  metric: 'reviewed' | 'coins' | 'challenge';
}

export interface EmployeeProfile {
  id: string;
  fullName: string;
  roleTitle: string;
  departmentId: Exclude<DepartmentId, 'all'>;
  departmentLabel: string;
  locationLabel: string;
  employeeCode: string;
  avatarUrl: string;
  baseSoliCoins: number;
  baseXp: number;
  xpPerLevel: number;
  currentStreakDays: number;
  joinedLabel: string;
  isDemoProfile: boolean;
}

export type GameModeId =
  | 'quick_quiz'
  | 'correct_statements'
  | 'product_challenge'
  | 'daily_challenge'
  | 'smart_review';

export type GameQuestionCount = 5 | 10 | 15;

export interface ScoringConfig {
  correctPoints: number;
  incorrectPoints: number;
  maxSpeedBonus: number;
  timerSecondsByMode: Record<GameModeId, number | null>;
  dailyChallengeRewardCoins: number;
  dailyChallengeRewardXp: number;
  coinsPerCorrectAnswer: number;
  xpPerCorrectAnswer: number;
}

export interface GameConfig {
  mode: GameModeId;
  categoryId: ProductCategoryId | 'all';
  productId: string | 'all';
  difficulty: DifficultyLevel | 'all';
  questionCount: GameQuestionCount;
}

export interface QuestionAnswerInput {
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  matchingSelections?: Record<string, string>;
  blankText?: string;
}

export interface StatementFeedbackItem {
  id: string;
  text: string;
  selected: boolean;
  isActuallyCorrect: boolean;
}

export interface QuestionEvaluationResult {
  questionId: string;
  questionText: string;
  questionType: QuestionType;
  productId: string;
  categoryId: ProductCategoryId;
  difficulty: DifficultyLevel;
  isCorrect: boolean;
  timedOut: boolean;
  earnedPoints: number;
  basePoints: number;
  speedBonus: number;
  timeSpentSeconds: number;
  selectedAnswerSummary: string;
  correctAnswerSummary: string;
  explanation: string;
  statementFeedback?: StatementFeedbackItem[];
}

export interface GameSessionResult {
  id: string;
  mode: GameModeId;
  modeLabelFa: string;
  completedAt: string;
  isoDate: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercent: number;
  totalTimeSpentSeconds: number;
  totalPoints: number;
  basePointsTotal: number;
  speedBonusTotal: number;
  rewardCoins: number;
  rewardXp: number;
  productsCoveredIds: string[];
  incorrectQuestionIds: string[];
  answers: QuestionEvaluationResult[];
  configSnapshot: GameConfig;
  dailyChallengeKey?: string;
}

export type MasteryLevel =
  | 'not_started'
  | 'learning'
  | 'developing'
  | 'good'
  | 'mastered';

export type KnowledgeAreaStatus = 'strong' | 'developing' | 'weak' | 'not_started';

export interface SpacedRepetitionConfig {
  /** Review interval schedule in days after each consecutive correct recall. */
  intervalDays: number[];
  /** Number of days before an unreviewed question is nudged back into the review queue. */
  staleAfterDays: number;
  /** Threshold accuracy below which a product is treated as weak / needing review. */
  weakAccuracyThreshold: number;
  /** Minimum attempts, answered questions, and accuracy required for Mastered level. */
  masteryMinQuestions: number;
  masteryMinAccuracy: number;
  masteryMinAttempts: number;
}

export interface ProductKnowledgeRecord {
  productId: string;
  studied: boolean;
  questionsAnswered: number;
  correctAnswers: number;
  accuracyPercent: number;
  attempts: number;
  lastStudyDate?: string;
  lastReviewDate?: string;
  masteryLevel: MasteryLevel;
  nextReviewDate?: string;
}

export interface QuestionReviewState {
  questionId: string;
  productId: string;
  categoryId: ProductCategoryId;
  stage: number;
  intervalDays: number;
  lastReviewedAt: string;
  nextReviewDate: string;
  lastResult: 'correct' | 'incorrect';
  missCount: number;
  correctStreak: number;
}

export interface LearningActivityLogItem {
  id: string;
  type: 'study' | 'game' | 'review' | 'daily_challenge' | 'mastery_up';
  title: string;
  description: string;
  isoDate: string;
  timestamp: string;
  productId?: string;
  categoryId?: ProductCategoryId;
}

export interface KnowledgeTrendPoint {
  id: string;
  label: string;
  isoDate: string;
  cumulativeAccuracy: number;
  totalQuestionsAnswered: number;
  masteredProductsCount: number;
  sessionAccuracy: number;
}

export interface LearningProfileState {
  productStudyDates: Record<string, string>;
  /** Keyed by questionId for spaced repetition scheduling. */
  reviewSchedule: Record<string, QuestionReviewState>;
  /** Deduplication guard so completed sessions never update knowledge scores twice. */
  processedSessionIds: string[];
  recentActivities: LearningActivityLogItem[];
  knowledgeTrend: KnowledgeTrendPoint[];
  reviewSessionsCompleted: number;
  readNotificationIds: string[];
  /** Previous accuracy snapshots per category to detect genuine knowledge improvement. */
  categoryAccuracySnapshots: Partial<Record<ProductCategoryId, number>>;
}

export type LearningPathStatus = 'Draft' | 'Pending Review' | 'Published' | 'Archived';

export interface LearningPath {
  id: string;
  titleFa: string;
  subtitle: string;
  description: string;
  objectives: string[];
  categoryIds: ProductCategoryId[];
  productIds: string[];
  learningMaterialIds: string[];
  requiredQuizCount: number;
  minAssessmentAccuracy: number;
  estimatedMinutes: number;
  contentStatus: LearningPathStatus;
  isDemoContent: boolean;
}

export interface LearningRecommendation {
  id: string;
  type:
    | 'review_weak_product'
    | 'practice_missed_questions'
    | 'learn_new_product'
    | 'explore_category'
    | 'continue_learning_path';
  priority: number;
  title: string;
  reason: string;
  actionLabel: string;
  targetSection: NavSectionId;
  targetProductId?: string;
  targetCategoryId?: ProductCategoryId;
  targetPathId?: string;
  questionIds?: string[];
  accentTone: 'crimson' | 'orange' | 'success' | 'neutral';
}

export interface LearningNotificationItem {
  id: string;
  type: 'due_review' | 'unfinished_path' | 'new_product' | 'category_improved';
  title: string;
  message: string;
  isoDate: string;
  targetSection: NavSectionId;
  targetProductId?: string;
  targetPathId?: string;
  isRead: boolean;
}

// ---------- Phase 6 Gamification, SoliCoins & Rewards Types ----------

export type TransactionType = 'earned' | 'spent' | 'adjustment';

export type TransactionDirection = 'credit' | 'debit';

export interface SoliCoinTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  direction: TransactionDirection;
  /** Always a positive integer; sign is determined by `direction`. */
  amount: number;
  description: string;
  isoDate: string;
  timestamp: string;
  relatedActivity: string;
  /** Unique idempotency key preventing duplicate reward credits or redemptions. */
  referenceId: string;
  isDemoRecord?: boolean;
}

export type RewardRuleId =
  | 'daily_challenge'
  | 'learning_path'
  | 'master_product'
  | 'scheduled_review'
  | 'game_accuracy_90'
  | 'streak_7_days'
  | 'streak_30_days';

export interface RewardRuleConfig {
  id: RewardRuleId;
  titleFa: string;
  description: string;
  soliCoins: number;
  xp: number;
  enabled: boolean;
}

export interface XpLevelDefinition {
  level: number;
  nameFa: string;
  requiredXp: number;
  description: string;
  accentTone: 'neutral' | 'crimson' | 'orange' | 'success';
}

export type BadgeCategoryId = 'learning' | 'accuracy' | 'consistency' | 'exploration';

export type BadgeConditionMetric =
  | 'products_studied'
  | 'products_mastered'
  | 'correct_streak'
  | 'max_game_accuracy'
  | 'perfect_game_count'
  | 'learning_streak_days'
  | 'categories_explored'
  | 'paths_completed'
  | 'categories_with_mastery';

export type BadgeIconName =
  | 'book'
  | 'award'
  | 'target'
  | 'shield'
  | 'flame'
  | 'compass'
  | 'sparkles'
  | 'check_circle'
  | 'trophy'
  | 'layers';

export interface BadgeDefinition {
  id: string;
  category: BadgeCategoryId;
  nameFa: string;
  description: string;
  conditionLabel: string;
  metric: BadgeConditionMetric;
  threshold: number;
  iconName: BadgeIconName;
  enabled: boolean;
}

export interface UnlockedBadgeRecord {
  badgeId: string;
  unlockedAtIso: string;
  unlockedDisplayDate: string;
}

export type MissionPeriod = 'daily' | 'weekly';

export type MissionMetric =
  | 'study_product'
  | 'complete_game'
  | 'review_incorrect'
  | 'complete_scheduled_review'
  | 'master_product'
  | 'complete_learning_activity'
  | 'accuracy_percent';

export interface MissionDefinition {
  id: string;
  period: MissionPeriod;
  titleFa: string;
  description: string;
  metric: MissionMetric;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  enabled: boolean;
}

export interface MissionProgressItem {
  mission: MissionDefinition;
  current: number;
  target: number;
  percent: number;
  completed: boolean;
  rewardClaimed: boolean;
  deadlineIso: string;
  periodKey: string;
}

export type RewardCategoryId = 'certificate' | 'profile_frame' | 'exclusive_badge' | 'virtual_item';

export interface RewardCatalogItem {
  id: string;
  nameFa: string;
  description: string;
  category: RewardCategoryId;
  costCoins: number;
  available: boolean;
  singleClaim: boolean;
  iconName: 'award' | 'frame' | 'badge' | 'gift';
  /** Optional visual preview class for profile frame rewards. */
  frameAccentClass?: string;
  isDemoItem: boolean;
}

export interface RewardRedemptionRecord {
  id: string;
  rewardId: string;
  rewardNameFa: string;
  costCoins: number;
  isoDate: string;
  timestamp: string;
  statusLabel: string;
  transactionId: string;
  isDemoRecord: boolean;
}

export interface StreakState {
  /** Local dates (YYYY-MM-DD) containing at least one meaningful learning activity. */
  activeLocalDates: string[];
  longestStreakDays: number;
}

export interface GamificationConfig {
  rewardRules: RewardRuleConfig[];
  levels: XpLevelDefinition[];
  badges: BadgeDefinition[];
  missions: MissionDefinition[];
  rewardCatalog: RewardCatalogItem[];
  coinsPerCorrectAnswer: number;
  xpPerCorrectAnswer: number;
  xpPerProductStudy: number;
  coinsPerProductStudy: number;
}

export interface GamificationUserState {
  transactions: SoliCoinTransaction[];
  unlockedBadges: Record<string, UnlockedBadgeRecord>;
  claimedMissionKeys: string[];
  redemptions: RewardRedemptionRecord[];
  streak: StreakState;
  /** Tracks best consecutive correct answers in educational games/reviews. */
  bestCorrectAnswerStreak: number;
  /** Tracks current running consecutive correct answers across games. */
  currentCorrectAnswerStreak: number;
  /** Tracks rewarded XP amount separately from SoliCoin currency. */
  xpEventLedger: Record<string, number>;
  /** Total XP granted via manual admin adjustments or event bonuses. */
  equippedProfileFrameRewardId?: string | null;
  /** Most recently unlocked badge IDs for pleasant unlock celebration UI. */
  lastUnlockedBadgeIds: string[];
}

export interface UserProgressState {
  reviewedProductIds: string[];
  recentlyViewedProductIds: string[];
  completedDailyChallengeIds: string[];
  savedGameReminderIds: string[];
  interestedCampaignIds: string[];
  earnedBonusCoins: number;
  earnedBonusXp: number;
  numeralLocale: NumeralLocale;
  gameHistory: GameSessionResult[];
  learningProfile: LearningProfileState;
  gamification: GamificationUserState;
  competitions: CompetitionUserState;
}

// ---------- Phase 7 Competitions, Duels, Leagues & Campaigns Types ----------

export type CompetitionType = 'individual' | 'team';

export type CompetitionStatus = 'draft' | 'upcoming' | 'active' | 'paused' | 'completed';

export interface CompetitionRewardConfig {
  xp: number;
  soliCoins: number;
  exclusiveBadgeId?: string;
  exclusiveBadgeLabel?: string;
  profileFrameRewardId?: string;
  certificateTitle?: string;
}

export interface CompetitionParticipantSnapshot {
  userId: string;
  name: string;
  avatarUrl?: string;
  departmentLabel?: string;
  teamId?: string;
  score: number;
  correctCount: number;
  answeredCount: number;
  accuracyPercent: number;
  completedActivities: number;
  isSimulated: boolean;
}

export interface CompetitionRecord {
  id: string;
  titleFa: string;
  description: string;
  type: CompetitionType;
  status: CompetitionStatus;
  startDateIso: string;
  endDateIso: string;
  timeframeLabel: string;
  categoryIds: ProductCategoryId[];
  eligibleProductIds: string[];
  eligibleQuestionIds: string[];
  maxParticipants: number;
  questionCount: number;
  timeLimitSeconds: number;
  minAccuracyForReward: number;
  reward: CompetitionRewardConfig;
  joinedUserIds: string[];
  joinedTeamIds: string[];
  participants: CompetitionParticipantSnapshot[];
  bannerImageUrl?: string;
  isDemoData: boolean;
  rulesSummary: string[];
}

export type DuelStatus =
  | 'pending_incoming'
  | 'pending_outgoing'
  | 'accepted'
  | 'completed'
  | 'rejected';

export interface DuelParticipantInfo {
  id: string;
  name: string;
  roleTitle?: string;
  avatarUrl?: string;
  departmentLabel?: string;
  isSimulated: boolean;
}

export interface DuelAnswerSummary {
  questionId: string;
  isCorrect: boolean;
  basePoints: number;
  speedBonus: number;
  totalPoints: number;
  timeSpentSeconds: number;
}

export interface DuelRecord {
  id: string;
  challenger: DuelParticipantInfo;
  opponent: DuelParticipantInfo;
  categoryId: ProductCategoryId | 'all';
  productId: string | 'all';
  questionCount: number;
  timeLimitSeconds: number;
  questionIds: string[];
  status: DuelStatus;
  createdAtIso: string;
  createdDisplayTime: string;
  completedAtIso?: string;
  challengerAnswers: DuelAnswerSummary[];
  challengerCorrect: number;
  challengerScore: number;
  challengerTimeSeconds: number;
  opponentCorrect: number;
  opponentScore: number;
  opponentTimeSeconds: number;
  winnerId: string | 'draw' | null;
  rewardCoins: number;
  rewardXp: number;
  isSimulatedOpponent: boolean;
  resultNote?: string;
}

export type LeaderboardDimension =
  | 'overall'
  | 'weekly'
  | 'monthly'
  | 'category'
  | 'competition';

export interface LeaderboardRankingConfig {
  /** Weight per verified correct answer. */
  correctAnswerPoints: number;
  /** Weight applied to accuracy percentage (0–100). */
  accuracyMultiplier: number;
  /** Bonus for completing a learning session or product study. */
  activityCompletionPoints: number;
  /** Bonus per duel victory. */
  duelWinPoints: number;
  /** Minimum answered questions required to earn full accuracy bonus. */
  minQuestionsForAccuracyBonus: number;
}

export interface DemoColleagueProfile {
  id: string;
  fullName: string;
  roleTitle: string;
  departmentLabel?: string;
  avatarUrl?: string;
  level: number;
  overallScore: number;
  weeklyScore: number;
  monthlyScore: number;
  previousOverallRank: number;
  previousWeeklyRank: number;
  previousMonthlyRank: number;
  accuracyPercent: number;
  answeredCount: number;
  duelWins: number;
  reviewedCount: number;
  categoryScores: Partial<Record<ProductCategoryId, number>>;
  isSimulated: boolean;
}

export interface RankedLeaderboardRow {
  rank: number;
  previousRank: number;
  rankDelta: number;
  userId: string;
  name: string;
  roleTitle?: string;
  avatarUrl?: string;
  departmentLabel?: string;
  score: number;
  accuracyPercent: number;
  duelWins: number;
  level: number;
  isCurrentUser: boolean;
  isSimulated: boolean;
}

export type LeagueTierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export interface LeagueDivisionMeta {
  id: LeagueTierId;
  order: number;
  nameFa: string;
  nameEn: string;
  minSeasonScore: number;
  promotionRewardCoins: number;
  promotionRewardXp: number;
  colorClass: string;
  bgClass: string;
  borderClass: string;
}

export interface LeagueMemberRecord {
  userId: string;
  name: string;
  avatarUrl?: string;
  departmentLabel?: string;
  tier: LeagueTierId;
  weeklyScore: number;
  accuracyPercent: number;
  isCurrentUser: boolean;
  isSimulated: boolean;
}

export interface LeagueSeasonResult {
  seasonNumber: number;
  weekKey: string;
  completedAtIso: string;
  previousTier: LeagueTierId;
  nextTier: LeagueTierId;
  finalRank: number;
  totalInDivision: number;
  outcome: 'promoted' | 'stayed' | 'demoted';
  finalScore: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface LeagueConfig {
  promotionCount: number;
  demotionCount: number;
  tiers: LeagueDivisionMeta[];
}

export interface LeagueState {
  currentTier: LeagueTierId;
  seasonNumber: number;
  currentWeekKey: string;
  members: LeagueMemberRecord[];
  lastSeasonResult: LeagueSeasonResult | null;
  history: LeagueSeasonResult[];
}

export interface TeamMemberRecord {
  userId: string;
  name: string;
  roleTitle?: string;
  avatarUrl?: string;
  departmentLabel?: string;
  verifiedContributionScore: number;
  accuracyPercent: number;
  completedActivities: number;
  isSimulated: boolean;
}

export interface TeamRecord {
  id: string;
  nameFa: string;
  description: string;
  inviteCode: string;
  departmentLabel?: string;
  createdByUserId: string;
  createdAtIso: string;
  members: TeamMemberRecord[];
  isDemoTeam: boolean;
}

export type CampaignStatus = 'upcoming' | 'active' | 'paused' | 'completed';

export interface CampaignRequiredActivity {
  id: string;
  type: 'study_product' | 'complete_game' | 'complete_duel';
  labelFa: string;
  targetCount: number;
}

export interface CampaignResultWinner {
  rank: number;
  name: string;
  departmentLabel?: string;
  score: number;
  accuracyPercent: number;
  achievementTitle: string;
  isCurrentUser?: boolean;
  isSimulated: boolean;
}

export interface CampaignRecord {
  id: string;
  titleFa: string;
  subtitle: string;
  description: string;
  bannerImageUrl?: string;
  status: CampaignStatus;
  startDateIso: string;
  endDateIso: string;
  timeframeLabel: string;
  eligibleAudienceLabel: string;
  categoryIds: ProductCategoryId[];
  selectedProductIds: string[];
  requiredActivities: CampaignRequiredActivity[];
  individualGoalCount: number;
  teamGoalCount?: number;
  isTeamCampaign: boolean;
  reward: CompetitionRewardConfig;
  joinedUserIds: string[];
  baseParticipantsCount: number;
  baseCompletedActivitiesCount: number;
  baseAverageAccuracy: number;
  baseTopPerformers: CampaignResultWinner[];
  certificateIssued: boolean;
  isDemoData: boolean;
}

export type CompetitionNotificationType =
  | 'duel_received'
  | 'duel_accepted'
  | 'competition_soon'
  | 'campaign_started'
  | 'competition_result'
  | 'league_change'
  | 'competition_reward';

export interface CompetitionNotificationItem {
  id: string;
  type: CompetitionNotificationType;
  title: string;
  message: string;
  isoDate: string;
  timestamp: string;
  targetTab?: 'competitions' | 'duels' | 'leaderboards' | 'leagues' | 'teams' | 'campaigns';
  targetId?: string;
  isRead: boolean;
  isDemoNotification?: boolean;
}

export interface CompetitionStoreState {
  competitions: CompetitionRecord[];
  campaigns: CampaignRecord[];
  teams: TeamRecord[];
  rankingConfig: LeaderboardRankingConfig;
  leagueConfig: LeagueConfig;
  colleagues: DemoColleagueProfile[];
}

export interface CompetitionUserState {
  joinedCompetitionIds: string[];
  joinedCampaignIds: string[];
  activeTeamId: string | null;
  duels: DuelRecord[];
  league: LeagueState;
  claimedCompetitionRewardKeys: string[];
  earnedCertificates: Array<{
    id: string;
    titleFa: string;
    sourceTitleFa: string;
    isoDate: string;
    isDemoRecord: boolean;
  }>;
  notifications: CompetitionNotificationItem[];
  /** Number of duel wins recorded for the current user. */
  duelWins: number;
  /** Number of duel draws recorded for the current user. */
  duelDraws: number;
  /** Number of duel losses recorded for the current user. */
  duelLosses: number;
  /** Accumulated verified score in current weekly league cycle. */
  leagueWeeklyBonusScore: number;
  /** Tracks activity IDs already counted in campaign/competition metrics. */
  countedActivityIds: string[];
}

export interface BargonjDataset {
  isDemoData: boolean;
  demoNoticeText: string;
  profile: EmployeeProfile;
  categories: ProductCategory[];
  products: Product[];
  dailyChallenge: DailyChallenge;
  recommendedActivities: LearningActivity[];
  games: GameModule[];
  campaigns: Campaign[];
  leaderboard: LeaderboardEntry[];
  achievements: Achievement[];
}
