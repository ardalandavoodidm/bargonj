import type {
  BadgeCategoryId,
  BadgeDefinition,
  GamificationConfig,
  GamificationUserState,
  MissionDefinition,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRuleConfig,
  SoliCoinTransaction,
  XpLevelDefinition,
} from '../types/domain';

export const BADGE_CATEGORY_META: Record<
  BadgeCategoryId,
  { id: BadgeCategoryId; labelFa: string; description: string }
> = {
  learning: {
    id: 'learning',
    labelFa: 'دستاوردهای یادگیری',
    description: 'مطالعه و تسلط عمیق بر کارت‌های محصول گروه سولیکو',
  },
  accuracy: {
    id: 'accuracy',
    labelFa: 'دستاوردهای دقت',
    description: 'پاسخ‌گویی دقیق و متوالی در بازی‌های آموزشی و مرور هوشمند',
  },
  consistency: {
    id: 'consistency',
    labelFa: 'دستاوردهای پیوستگی',
    description: 'حفظ عادت یادگیری روزانه با فعالیت‌های واقعی و هدفمند',
  },
  exploration: {
    id: 'exploration',
    labelFa: 'دستاوردهای کاوش',
    description: 'شناخت دسته‌بندی‌های متنوع و تکمیل مسیرهای ساختاریافته یادگیری',
  },
};

export const REWARD_CATEGORY_LABELS: Record<RewardCategoryId, string> = {
  certificate: 'گواهینامه دیجیتال',
  profile_frame: 'قاب پروفایل',
  exclusive_badge: 'نشان اختصاصی',
  virtual_item: 'آیتم مجازی یادگیری',
};

export const DEFAULT_REWARD_RULES: RewardRuleConfig[] = [
  {
    id: 'daily_challenge',
    titleFa: 'تکمیل چالش روزانه',
    description: 'پاسخ صحیح به چالش روزانه منتشرشده (یک‌بار در هر روز).',
    soliCoins: 50,
    xp: 80,
    enabled: true,
  },
  {
    id: 'learning_path',
    titleFa: 'تکمیل یک مسیر یادگیری',
    description: 'مطالعه تمام محصولات و قبولی در آزمون مسیر یادگیری (یک‌بار برای هر مسیر).',
    soliCoins: 100,
    xp: 160,
    enabled: true,
  },
  {
    id: 'master_product',
    titleFa: 'تسلط بر یک محصول جدید',
    description: 'رسیدن سطح تسلط محصول به «مسلط» بر اساس عملکرد واقعی (یک‌بار برای هر محصول).',
    soliCoins: 30,
    xp: 60,
    enabled: true,
  },
  {
    id: 'scheduled_review',
    titleFa: 'تکمیل مرور هوشمند زمان‌بندی‌شده',
    description: 'اتمام یک جلسه مرور هوشمند بدون تکرار پاداش روی همان جلسه.',
    soliCoins: 15,
    xp: 35,
    enabled: true,
  },
  {
    id: 'game_accuracy_90',
    titleFa: 'دستیابی به دقت ۹۰٪ یا بیشتر در بازی',
    description: 'پاداش دقت بالا برای هر بازی آموزشی تکمیل‌شده با حداقل ۹۰٪ پاسخ صحیح.',
    soliCoins: 20,
    xp: 45,
    enabled: true,
  },
  {
    id: 'streak_7_days',
    titleFa: 'پیوستگی یادگیری ۷ روزه',
    description: 'ثبت ۷ روز متوالی فعالیت واقعی آموزشی (یک‌بار در اولین رسیدن به هدف).',
    soliCoins: 50,
    xp: 100,
    enabled: true,
  },
  {
    id: 'streak_30_days',
    titleFa: 'پیوستگی یادگیری ۳۰ روزه',
    description: 'ثبت ۳۰ روز متوالی فعالیت واقعی آموزشی (یک‌بار در اولین رسیدن به هدف).',
    soliCoins: 150,
    xp: 250,
    enabled: true,
  },
];

export const DEFAULT_XP_LEVELS: XpLevelDefinition[] = [
  {
    level: 1,
    nameFa: 'تازه‌وارد',
    requiredXp: 0,
    description: 'آغاز مسیر شناخت محصولات و ساختار آموزشی بارگُنج.',
    accentTone: 'neutral',
  },
  {
    level: 2,
    nameFa: 'جویای دانش',
    requiredXp: 300,
    description: 'آشنایی اولیه با دسته‌بندی‌ها و شروع مرور فعال.',
    accentTone: 'neutral',
  },
  {
    level: 3,
    nameFa: 'یادگیرنده',
    requiredXp: 800,
    description: 'ادامه منظم بازی‌های آموزشی و تثبیت نکات کلیدی محصول.',
    accentTone: 'orange',
  },
  {
    level: 4,
    nameFa: 'کارشناس محصول',
    requiredXp: 1500,
    description: 'توانایی توضیح دقیق ویژگی‌ها، ترکیبات و تفاوت محصولات.',
    accentTone: 'crimson',
  },
  {
    level: 5,
    nameFa: 'متخصص محصول',
    requiredXp: 2500,
    description: 'تسلط گسترده بر چندین گروه محصول و دقت بالا در چالش‌ها.',
    accentTone: 'crimson',
  },
  {
    level: 6,
    nameFa: 'استاد محصولات',
    requiredXp: 4000,
    description: 'مرجع قابل اتکا در شناخت کامل سبد محصولات گروه سولیکو.',
    accentTone: 'orange',
  },
  {
    level: 7,
    nameFa: 'سفیر دانش',
    requiredXp: 6000,
    description: 'بالاترین سطح تجربه و الگوی یادگیری مستمر در بارگُنج.',
    accentTone: 'success',
  },
];

export const DEFAULT_BADGE_DEFINITIONS: BadgeDefinition[] = [
  // Learning Achievements
  {
    id: 'badge-first-study',
    category: 'learning',
    nameFa: 'مطالعه اولین محصول',
    description: 'اولین کارت محصول خود را به‌طور کامل مطالعه و ثبت کردید.',
    conditionLabel: 'مطالعه حداقل ۱ محصول',
    metric: 'products_studied',
    threshold: 1,
    iconName: 'book',
    enabled: true,
  },
  {
    id: 'badge-first-mastered',
    category: 'learning',
    nameFa: 'تسلط بر اولین محصول',
    description: 'اولین محصول را با دقت واقعی بالا به سطح «مسلط» رساندید.',
    conditionLabel: 'رسیدن ۱ محصول به سطح «مسلط»',
    metric: 'products_mastered',
    threshold: 1,
    iconName: 'check_circle',
    enabled: true,
  },
  {
    id: 'badge-study-10',
    category: 'learning',
    nameFa: 'مطالعه ۱۰ محصول',
    description: 'دانش پایه‌ای خود را روی ۱۰ محصول منتشرشده گسترش دادید.',
    conditionLabel: 'مطالعه ۱۰ محصول مختلف',
    metric: 'products_studied',
    threshold: 10,
    iconName: 'layers',
    enabled: true,
  },
  {
    id: 'badge-master-25',
    category: 'learning',
    nameFa: 'تسلط بر ۲۵ محصول',
    description: 'تسلط کم‌نظیر بر طیف گسترده‌ای از محصولات سولیکو.',
    conditionLabel: 'رسیدن ۲۵ محصول به سطح «مسلط»',
    metric: 'products_mastered',
    threshold: 25,
    iconName: 'shield',
    enabled: true,
  },

  // Accuracy Achievements
  {
    id: 'badge-streak-5-correct',
    category: 'accuracy',
    nameFa: '۵ پاسخ صحیح متوالی',
    description: 'پنج سؤال پیاپی را بدون خطا پاسخ دادید.',
    conditionLabel: 'ثبت ۵ پاسخ درست پشت‌سرهم',
    metric: 'correct_streak',
    threshold: 5,
    iconName: 'sparkles',
    enabled: true,
  },
  {
    id: 'badge-accuracy-90',
    category: 'accuracy',
    nameFa: 'دقت ۹۰ درصد',
    description: 'یک بازی یا مرور کامل را با دقت حداقل ۹۰٪ به پایان رساندید.',
    conditionLabel: 'کسب دقت حداقل ۹۰٪ در یک بازی',
    metric: 'max_game_accuracy',
    threshold: 90,
    iconName: 'target',
    enabled: true,
  },
  {
    id: 'badge-perfect-game',
    category: 'accuracy',
    nameFa: 'بازی بی‌نقص',
    description: 'تمام سؤالات یک بازی آموزشی را با دقت ۱۰۰٪ صحیح پاسخ دادید.',
    conditionLabel: 'تکمیل یک بازی با دقت ۱۰۰٪',
    metric: 'perfect_game_count',
    threshold: 1,
    iconName: 'trophy',
    enabled: true,
  },

  // Consistency Achievements
  {
    id: 'badge-streak-3',
    category: 'consistency',
    nameFa: 'پیوستگی ۳ روزه',
    description: 'سه روز متوالی با فعالیت یادگیری واقعی در بارگُنج همراه بودید.',
    conditionLabel: 'ثبت ۳ روز متوالی یادگیری',
    metric: 'learning_streak_days',
    threshold: 3,
    iconName: 'flame',
    enabled: true,
  },
  {
    id: 'badge-streak-7',
    category: 'consistency',
    nameFa: 'پیوستگی ۷ روزه',
    description: 'یک هفته کامل عادت مطالعه روزانه خود را حفظ کردید.',
    conditionLabel: 'ثبت ۷ روز متوالی یادگیری',
    metric: 'learning_streak_days',
    threshold: 7,
    iconName: 'flame',
    enabled: true,
  },
  {
    id: 'badge-streak-30',
    category: 'consistency',
    nameFa: 'پیوستگی ۳۰ روزه',
    description: 'یک ماه مداوم فعالیت آموزشی واقعی؛ الگوی تثبیت دانش.',
    conditionLabel: 'ثبت ۳۰ روز متوالی یادگیری',
    metric: 'learning_streak_days',
    threshold: 30,
    iconName: 'award',
    enabled: true,
  },

  // Exploration Achievements
  {
    id: 'badge-explore-5-cats',
    category: 'exploration',
    nameFa: 'کاوش ۵ دسته‌بندی محصول',
    description: 'در حداقل ۵ دسته‌بندی مختلف محصول مطالعه یا تمرین انجام داده‌اید.',
    conditionLabel: 'فعالیت در ۵ دسته‌بندی مختلف',
    metric: 'categories_explored',
    threshold: 5,
    iconName: 'compass',
    enabled: true,
  },
  {
    id: 'badge-complete-path',
    category: 'exploration',
    nameFa: 'تکمیل یک مسیر یادگیری',
    description: 'یک مسیر ساختاریافته آموزشی را با موفقیت به پایان رساندید.',
    conditionLabel: 'تکمیل حداقل ۱ مسیر یادگیری',
    metric: 'paths_completed',
    threshold: 1,
    iconName: 'award',
    enabled: true,
  },
  {
    id: 'badge-master-3-cats',
    category: 'exploration',
    nameFa: 'تسلط در ۳ دسته‌بندی مختلف',
    description: 'در سه گروه محصول مجزا حداقل یک محصول مسلط دارید.',
    conditionLabel: 'داشتن محصول مسلط در ۳ دسته',
    metric: 'categories_with_mastery',
    threshold: 3,
    iconName: 'layers',
    enabled: true,
  },
];

export const DEFAULT_MISSION_DEFINITIONS: MissionDefinition[] = [
  // Daily Missions
  {
    id: 'daily-study-1',
    period: 'daily',
    titleFa: 'مطالعه یک محصول',
    description: 'امروز حداقل یک کارت محصول منتشرشده را مطالعه و ثبت کنید.',
    metric: 'study_product',
    target: 1,
    rewardCoins: 10,
    rewardXp: 20,
    enabled: true,
  },
  {
    id: 'daily-game-1',
    period: 'daily',
    titleFa: 'تکمیل یک بازی آموزشی',
    description: 'امروز یک جلسه بازی آموزشی یا چالش روزانه را به پایان برسانید.',
    metric: 'complete_game',
    target: 1,
    rewardCoins: 15,
    rewardXp: 30,
    enabled: true,
  },
  {
    id: 'daily-review-incorrect-2',
    period: 'daily',
    titleFa: 'مرور دو پاسخ اشتباه',
    description: 'در مرور هوشمند امروز، حداقل ۲ سؤال نیازمند مرور را تمرین کنید.',
    metric: 'review_incorrect',
    target: 2,
    rewardCoins: 15,
    rewardXp: 25,
    enabled: true,
  },
  {
    id: 'daily-scheduled-review-1',
    period: 'daily',
    titleFa: 'تکمیل یک مرور زمان‌بندی‌شده',
    description: 'یک جلسه از صف مرور هوشمند (تکرار فاصله‌دار) را تکمیل کنید.',
    metric: 'complete_scheduled_review',
    target: 1,
    rewardCoins: 15,
    rewardXp: 30,
    enabled: true,
  },

  // Weekly Missions
  {
    id: 'weekly-study-5',
    period: 'weekly',
    titleFa: 'مطالعه ۵ محصول',
    description: 'در این هفته کارت ۵ محصول مختلف را مطالعه و ثبت کنید.',
    metric: 'study_product',
    target: 5,
    rewardCoins: 40,
    rewardXp: 70,
    enabled: true,
  },
  {
    id: 'weekly-master-3',
    period: 'weekly',
    titleFa: 'تسلط بر ۳ محصول',
    description: 'با پاسخ دقیق در بازی‌ها و مرورها، ۳ محصول را به سطح «مسلط» برسانید.',
    metric: 'master_product',
    target: 3,
    rewardCoins: 60,
    rewardXp: 100,
    enabled: true,
  },
  {
    id: 'weekly-activities-3',
    period: 'weekly',
    titleFa: 'تکمیل ۳ فعالیت آموزشی',
    description: 'در طول هفته حداقل ۳ بازی آموزشی، مرور هوشمند یا چالش روزانه کامل کنید.',
    metric: 'complete_learning_activity',
    target: 3,
    rewardCoins: 35,
    rewardXp: 65,
    enabled: true,
  },
  {
    id: 'weekly-accuracy-80',
    period: 'weekly',
    titleFa: 'حفظ دقت بالای ۸۰ درصد',
    description: 'میانگین دقت پاسخ‌گویی شما در فعالیت‌های این هفته حداقل ۸۰٪ باشد.',
    metric: 'accuracy_percent',
    target: 80,
    rewardCoins: 45,
    rewardXp: 85,
    enabled: true,
  },
];

export const DEFAULT_REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: 'rew-frame-gold',
    nameFa: 'قاب پروفایل طلایی بارگُنج (نمایشی)',
    description: 'قاب تزئینی طلایی گرم برای نمایش دور تصویر پروفایل در نسخه نمایشی بارگُنج.',
    category: 'profile_frame',
    costCoins: 200,
    available: true,
    singleClaim: true,
    iconName: 'frame',
    frameAccentClass: 'ring-4 ring-amber-warm-500 ring-offset-2 ring-offset-surface',
    isDemoItem: true,
  },
  {
    id: 'rew-cert-dairy',
    nameFa: 'گواهینامه دیجیتال کارشناس لبنیات (نمایشی)',
    description: 'گواهینامه دیجیتال درون‌برنامه‌ای به عنوان یادبود نمایشی شناخت گروه لبنیات.',
    category: 'certificate',
    costCoins: 300,
    available: true,
    singleClaim: true,
    iconName: 'award',
    isDemoItem: true,
  },
  {
    id: 'rew-virtual-pack',
    nameFa: 'بسته مطالعه ویژه محصولات جدید (نمایشی)',
    description: 'آیتم مجازی آموزشی شامل کارت‌های خلاصه مرور سریع محصولات تازه معرفی‌شده.',
    category: 'virtual_item',
    costCoins: 250,
    available: true,
    singleClaim: false,
    iconName: 'gift',
    isDemoItem: true,
  },
  {
    id: 'rew-badge-pioneer',
    nameFa: 'نشان اختصاصی پیشگام یادگیری (نمایشی)',
    description: 'نشان ویژه نمایشی ویژه همکاران فعال در چالش‌ها و مرورهای هوشمند.',
    category: 'exclusive_badge',
    costCoins: 350,
    available: true,
    singleClaim: true,
    iconName: 'badge',
    isDemoItem: true,
  },
  {
    id: 'rew-frame-crimson',
    nameFa: 'قاب پروفایل زرشکی ممتاز (نمایشی)',
    description: 'قاب رسمی با رنگ سازمانی زرشکی سولیکو برای شخصی‌سازی نمایه کارمند.',
    category: 'profile_frame',
    costCoins: 450,
    available: true,
    singleClaim: true,
    iconName: 'frame',
    frameAccentClass: 'ring-4 ring-crimson-600 ring-offset-2 ring-offset-surface',
    isDemoItem: true,
  },
  {
    id: 'rew-cert-ambassador',
    nameFa: 'گواهینامه دیجیتال سفیر دانش (نمایشی)',
    description: 'لوح تقدیر دیجیتال نمایشی برای همکارانی که به سطوح عالی دانش محصول می‌رسند.',
    category: 'certificate',
    costCoins: 800,
    available: true,
    singleClaim: true,
    iconName: 'award',
    isDemoItem: true,
  },
  {
    id: 'rew-seasonal-unavailable',
    nameFa: 'کارت افتخار رویداد فصلی (ناموجود)',
    description: 'این پاداش نمایشی در حال حاضر تکمیل ظرفیت شده و برای آزمایش کنترل موجودی درج شده است.',
    category: 'exclusive_badge',
    costCoins: 600,
    available: false,
    singleClaim: true,
    iconName: 'badge',
    isDemoItem: true,
  },
];

export function createDefaultGamificationConfig(): GamificationConfig {
  return {
    rewardRules: DEFAULT_REWARD_RULES.map((r) => ({ ...r })),
    levels: DEFAULT_XP_LEVELS.map((l) => ({ ...l })),
    badges: DEFAULT_BADGE_DEFINITIONS.map((b) => ({ ...b })),
    missions: DEFAULT_MISSION_DEFINITIONS.map((m) => ({ ...m })),
    rewardCatalog: DEFAULT_REWARD_CATALOG.map((c) => ({ ...c })),
    coinsPerCorrectAnswer: 5,
    xpPerCorrectAnswer: 12,
    xpPerProductStudy: 25,
    coinsPerProductStudy: 0,
  };
}

function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildDemoRecentLocalDates(count: number, baseDate: Date = new Date()): string[] {
  const dates: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const dt = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - i);
    dates.push(formatLocalIso(dt));
  }
  return dates;
}

export function createInitialOpeningTransaction(
  userId = 'emp-demo-01',
  openingBalance = 1250
): SoliCoinTransaction {
  const todayLocal = formatLocalIso(new Date());
  return {
    id: 'TX-OPEN-1001',
    userId,
    type: 'adjustment',
    direction: 'credit',
    amount: Math.max(0, Math.round(openingBalance)),
    description: 'موجودی اولیه نمایشی حساب کارمند در آغاز محیط آزمایشی بارگُنج',
    isoDate: todayLocal,
    timestamp: 'ثبت اولیه نمایشی',
    relatedActivity: 'موجودی اولیه حساب',
    referenceId: 'opening-demo-balance',
    isDemoRecord: true,
  };
}

export function createEmptyGamificationUserState(
  userId = 'emp-demo-01',
  openingCoins = 1250,
  seedDemoStreak = true
): GamificationUserState {
  const activeDates = seedDemoStreak ? buildDemoRecentLocalDates(4) : [];
  return {
    transactions: [createInitialOpeningTransaction(userId, openingCoins)],
    unlockedBadges: {},
    claimedMissionKeys: [],
    redemptions: [],
    streak: {
      activeLocalDates: activeDates,
      longestStreakDays: activeDates.length,
    },
    bestCorrectAnswerStreak: 0,
    currentCorrectAnswerStreak: 0,
    xpEventLedger: {},
    equippedProfileFrameRewardId: null,
    lastUnlockedBadgeIds: [],
  };
}
