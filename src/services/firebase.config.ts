/**
 * Placeholder boundary for Phase 2 Firebase Integration.
 * No credentials or live SDK imports are bundled in Phase 1.
 *
 * When enabling Firebase in Phase 2:
 * 1. Configure VITE_FIREBASE_* environment variables securely.
 * 2. Implement FirebaseBargonjRepository in src/services/repository.ts.
 * 3. Swap the active repository export without rewriting UI components.
 */

export interface FirebaseServiceConfig {
  projectId: string;
  authDomain: string;
  firestoreDatabaseId?: string;
}

export const PHASE_1_STORAGE_KEY = 'bargonj_phase1_demo_progress_v1';
export const PHASE_3_CMS_STORAGE_KEY = 'bargonj_cms_v2';

export const FIREBASE_INTEGRATION_STATUS = {
  enabled: false,
  plannedCollections: [
    'employees',
    'product_categories',
    'products',
    'questions',
    'learning_materials',
    'activity_logs',
    'version_history',
    'learning_progress',
    'product_knowledge_profiles',
    'spaced_repetition_queue',
    'learning_paths',
    'learning_notifications',
    'game_sessions',
    'game_scoring_config',
    'daily_challenges',
    'campaigns',
    'leaderboard_snapshots',
    'solicoin_transactions',
    'reward_rules',
    'xp_levels',
    'badges',
    'user_achievements',
    'missions',
    'reward_catalog',
    'reward_redemptions',
    'learning_streaks',
    'competitions',
    'duels',
    'teams',
    'league_seasons',
    'league_memberships',
    'competition_campaigns',
    'competition_notifications',
    'ranking_rules',
    'competition_rewards_ledger',
  ],
} as const;
