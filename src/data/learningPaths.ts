import type { LearningPath } from '../types/domain';

/**
 * Structured Demo Learning Paths for Phase 5.
 * Every product, material, and category references existing Published BARGONJ content.
 * Structured so a future Admin Panel extension can create, edit, and publish paths dynamically.
 */
export const DEMO_LEARNING_PATHS: LearningPath[] = [
  {
    id: 'path-dairy-basics',
    titleFa: 'شناخت محصولات لبنی',
    subtitle: 'پایه دانش سبد لبنیات روزانه گروه سولیکو',
    description:
      'آشنایی کاربردی با محصولات کلیدی لبنی شامل ماست، پنیر، شیر و خامه به همراه نکات زنجیره سرد و معرفی فروش.',
    objectives: [
      'درک ویژگی‌های اصلی و شرایط نگهداری لبنیات تازه',
      'پاسخ دقیق به پرسش‌های متداول مشتریان درباره ارزش غذایی',
      'کسب حداقل دقت ۷۰٪ در آزمون پایانی مسیر',
    ],
    categoryIds: ['yogurt', 'cheese', 'milk', 'cream_dairy_fat'],
    productIds: [
      'prod-yogurt-greek',
      'prod-cheese-feta',
      'prod-milk-lactosefree',
      'prod-cream-butter',
    ],
    learningMaterialIds: ['LM-201'],
    requiredQuizCount: 5,
    minAssessmentAccuracy: 70,
    estimatedMinutes: 15,
    contentStatus: 'Published',
    isDemoContent: true,
  },
  {
    id: 'path-cheese-specialist',
    titleFa: 'متخصص پنیر',
    subtitle: 'شناخت بافت، نمک و فروش ترکیبی خانواده پنیر',
    description:
      'تمرکز تخصصی روی تفاوت پنیر سفید مدیترانه‌ای و پنیر خامه‌ای گردویی، نحوه نگهداری پس از باز شدن و پیشنهاد کنار نان تازه.',
    objectives: [
      'تشخیص مخاطب هدف هر نوع پنیر صبحانه',
      'بیان اصول صحیح نگهداری پس از باز شدن بسته‌بندی',
      'تکمیل ارزیابی دانشی با حداقل دقت ۷۵٪',
    ],
    categoryIds: ['cheese'],
    productIds: ['prod-cheese-feta', 'prod-cheese-walnut'],
    learningMaterialIds: [],
    requiredQuizCount: 3,
    minAssessmentAccuracy: 75,
    estimatedMinutes: 10,
    contentStatus: 'Published',
    isDemoContent: true,
  },
  {
    id: 'path-yogurt-specialist',
    titleFa: 'متخصص ماست',
    subtitle: 'آشنایی عمیق با ماست یونانی پرپروتئین',
    description:
      'بررسی فرآیند آبگیری، کاربرد دوگانه در صبحانه و آشپزی و شرایط استاندارد یخچالی برای معرفی حرفه‌ای به مشتری.',
    objectives: [
      'بیان ساده تفاوت بافت ماست یونانی و سنتی',
      'یادآوری دمای نگهداری ۲ تا ۶ درجه و ماندگاری پس از باز شدن',
      'پاسخ صحیح به حداقل ۷۵٪ سؤالات گروه ماست',
    ],
    categoryIds: ['yogurt'],
    productIds: ['prod-yogurt-greek'],
    learningMaterialIds: [],
    requiredQuizCount: 3,
    minAssessmentAccuracy: 75,
    estimatedMinutes: 8,
    contentStatus: 'Published',
    isDemoContent: true,
  },
  {
    id: 'path-new-products',
    titleFa: 'شناخت محصولات جدید',
    subtitle: 'معرفی سریع محصولات تازه منتشرشده در سبد',
    description:
      'مسیر کوتاه برای همگام‌ماندن همکاران با محصولات تازه اضافه‌شده در گروه‌های نان، پنیر و بستنی و دسر منجمد.',
    objectives: [
      'مطالعه ویژگی‌ها و نقاط فروش محصولات جدید سبد',
      'جلوگیری از خطاهای رایج نگهداری نان و بستنی',
      'کسب حداقل دقت ۷۰٪ در سنجش محصولات جدید',
    ],
    categoryIds: ['bread', 'cheese', 'ice_cream'],
    productIds: [
      'prod-bread-sourdough',
      'prod-cheese-walnut',
      'prod-icecream-pistachio',
    ],
    learningMaterialIds: ['LM-202'],
    requiredQuizCount: 4,
    minAssessmentAccuracy: 70,
    estimatedMinutes: 12,
    contentStatus: 'Published',
    isDemoContent: true,
  },
  {
    id: 'path-milk-group',
    titleFa: 'آشنایی با گروه محصولات شیر',
    subtitle: 'شناخت علمی و پاسخ‌گویی به سؤالات شیر بدون لاکتوز',
    description:
      'تسلط کامل بر فرآیند آنزیمی شیر بدون لاکتوز، حفظ کلسیم و پروتئین و رفع باورهای نادرست درباره قند افزوده.',
    objectives: [
      'توضیح علمی شیرینی طبیعی شیر بدون لاکتوز بدون ابهام',
      'آشنایی با شرایط نگهداری پیش و پس از باز شدن بسته‌بندی',
      'کسب حداقل دقت ۸۰٪ در ارزیابی پایانی شیر',
    ],
    categoryIds: ['milk'],
    productIds: ['prod-milk-lactosefree'],
    learningMaterialIds: ['LM-201'],
    requiredQuizCount: 5,
    minAssessmentAccuracy: 80,
    estimatedMinutes: 10,
    contentStatus: 'Published',
    isDemoContent: true,
  },
];
