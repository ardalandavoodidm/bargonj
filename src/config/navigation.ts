import type { AdminTabId, NavSectionId, UserRole } from '../types/domain';

export type NavGroupId = 'learning' | 'engagement' | 'management';

export const NAV_GROUPS: Array<{ id: NavGroupId; label: string }> = [
  { id: 'learning', label: 'یادگیری و دانش' },
  { id: 'engagement', label: 'تعامل و رقابت' },
  { id: 'management', label: 'حساب و مدیریت' },
];

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
  pageTitle: string;
  pageSubtitle: string;
  group: NavGroupId;
  iconName: 'home' | 'graduation' | 'award' | 'package' | 'gamepad' | 'trophy' | 'user' | 'shield';
  requiresAdminAccess?: boolean;
  hideOnMobileBottom?: boolean;
}

export interface RoleMeta {
  id: UserRole;
  labelFa: string;
  shortLabelFa: string;
  actorName: string;
  description: string;
}

export const ROLE_OPTIONS: RoleMeta[] = [
  {
    id: 'employee',
    labelFa: 'کارمند (نمایشی)',
    shortLabelFa: 'کارمند',
    actorName: 'سارا محمدی',
    description: 'مرور محصولات منتشرشده، یادگیری و استفاده از چالش‌ها.',
  },
  {
    id: 'content_manager',
    labelFa: 'مدیر محتوا (نمایشی)',
    shortLabelFa: 'مدیر محتوا',
    actorName: 'نگار رضایی (مدیر محتوا)',
    description: 'ایجاد و ویرایش پیش‌نویس محصولات، محتوای آموزشی و سؤالات و ارسال برای بررسی.',
  },
  {
    id: 'admin',
    labelFa: 'مدیر ارشد (نمایشی)',
    shortLabelFa: 'مدیر ارشد',
    actorName: 'مهرداد کریمی (مدیر ارشد)',
    description: 'دسترسی کامل شامل بررسی، تأیید، انتشار، بایگانی، دسته‌بندی‌ها و تنظیمات.',
  },
];

export function getRoleMeta(role: UserRole): RoleMeta {
  return ROLE_OPTIONS.find((item) => item.id === role) ?? ROLE_OPTIONS[0];
}

export type AdminTabGroupId = 'content' | 'engagement' | 'system' | 'quality';

export interface AdminTabConfig {
  id: AdminTabId;
  label: string;
  description: string;
  group: AdminTabGroupId;
}

export const ADMIN_TAB_GROUPS: Array<{ id: AdminTabGroupId; label: string }> = [
  { id: 'content', label: 'محتوا و انتشار' },
  { id: 'engagement', label: 'یادگیری و رقابت' },
  { id: 'system', label: 'سازمان و زیرساخت' },
  { id: 'quality', label: 'پایش و کیفیت' },
];

export const ADMIN_TABS: AdminTabConfig[] = [
  { id: 'overview', label: 'نمای کلی', group: 'content', description: 'آمار محتوا، صف بررسی و آخرین تغییرات' },
  { id: 'products', label: 'مدیریت محصولات', group: 'content', description: 'افزودن، ویرایش، ارسال برای بررسی، انتشار و بایگانی محصولات' },
  { id: 'questions', label: 'بانک سؤالات', group: 'content', description: 'مدیریت ۵ نوع سؤال آموزشی متصل به محصولات و منابع تأییدشده' },
  { id: 'learning', label: 'محتوای آموزشی', group: 'content', description: 'مدیریت درسنامه‌ها و یادداشت‌های آموزشی مرتبط با محصولات' },
  { id: 'review', label: 'بررسی و تأیید', group: 'content', description: 'پیش‌نمایش کارمندی، بررسی منبع و تأیید یا رد محتوا با یادداشت' },
  { id: 'categories', label: 'دسته‌بندی‌ها', group: 'content', description: 'مدیریت اطلاعات ۸ دسته‌بندی محصولات و آمار هر دسته' },
  { id: 'gamification', label: 'گیمیفیکیشن', group: 'engagement', description: 'تنظیم قوانین سولی‌کوین، XP، سطوح، نشان‌ها، مأموریت‌ها و کاتالوگ پاداش' },
  { id: 'competitions', label: 'مدیریت رقابت‌ها', group: 'engagement', description: 'ایجاد و مدیریت رقابت‌ها، کمپین‌های سازمانی، تیم‌ها، قوانین رتبه‌بندی و جوایز' },
  { id: 'firebase', label: 'سازمان، پلتفرم و زیرساخت', group: 'system', description: 'کنسول مالک پلتفرم، مدیریت ساختار سازمانی، کارکنان، رسانه، درون‌ریزی/برون‌ریزی و تحلیل داده' },
  { id: 'qa', label: 'QA و پایلوت', group: 'quality', description: 'حسابرسی کیفیت، فهرست خطاها، آزمایش پذیرش (UAT)، مدیریت پایلوت، بازخوردها و مقیاس‌پذیری' },
  { id: 'activity', label: 'گزارش فعالیت‌ها', group: 'quality', description: 'تاریخچه تغییرات، ویرایش‌ها، اصلاحات پاداش و گردش وضعیت محتوا' },
];

export function isValidAdminTab(value: string): value is AdminTabId {
  return ADMIN_TABS.some((tab) => tab.id === value);
}

/**
 * Centralized single source of truth for primary navigation across desktop and mobile.
 */
export const MAIN_NAVIGATION: NavItemConfig[] = [
  {
    id: 'home',
    label: 'خانه',
    pageTitle: 'داشبورد یادگیری',
    pageSubtitle: 'اول یادگیری، دوم بازی، سوم رقابت',
    group: 'learning',
    iconName: 'home',
  },
  {
    id: 'learning',
    label: 'یادگیری من',
    pageTitle: 'یادگیری من و مرور هوشمند',
    pageSubtitle: 'پیشنهادهای شخصی‌سازی‌شده، مسیرهای یادگیری، نقشه دانش و تکرار فاصله‌دار',
    group: 'learning',
    iconName: 'graduation',
    hideOnMobileBottom: true,
  },
  {
    id: 'products',
    label: 'محصولات',
    pageTitle: 'کتابخانه محصولات',
    pageSubtitle: 'شناخت دقیق ترکیبات، ویژگی‌ها و نکات کلیدی فروش محصولات گروه سولیکو',
    group: 'learning',
    iconName: 'package',
  },
  {
    id: 'games',
    label: 'بازی‌ها',
    pageTitle: 'بازی‌های آموزشی',
    pageSubtitle: 'مرور فعال و جذاب مفاهیم محصول در قالب تجربه‌های کوتاه و هدفمند',
    group: 'engagement',
    iconName: 'gamepad',
  },
  {
    id: 'competitions',
    label: 'رقابت‌ها',
    pageTitle: 'مرکز رقابت‌ها، دوئل‌ها و لیگ‌ها',
    pageSubtitle: 'دوئل‌های یک‌به‌یک، جدول امتیازات چندبُعدی، لیگ هفتگی، رقابت تیمی و کمپین‌های سازمانی',
    group: 'engagement',
    iconName: 'trophy',
  },
  {
    id: 'achievements',
    label: 'دستاوردهای من',
    pageTitle: 'دستاوردهای من و پاداش‌ها',
    pageSubtitle: 'کیف پول سولی‌کوین، سطوح XP، نشان‌ها، مأموریت‌ها، پیوستگی و مرکز پاداش‌ها',
    group: 'engagement',
    iconName: 'award',
    hideOnMobileBottom: true,
  },
  {
    id: 'profile',
    label: 'پروفایل من',
    pageTitle: 'پروفایل و پیشرفت من',
    pageSubtitle: 'خلاصه مسیر یادگیری، دستاوردها، موجودی سولی‌کوین و تنظیمات نمایش',
    group: 'management',
    iconName: 'user',
  },
  {
    id: 'admin',
    label: 'مدیریت',
    pageTitle: 'پنل مدیریت سازمانی',
    pageSubtitle: 'مدیریت محصولات، بانک سؤالات، یادگیری، ساختار سازمانی و صف بررسی و تأیید',
    group: 'management',
    iconName: 'shield',
    requiresAdminAccess: true,
  },
];

export const DEFAULT_SECTION: NavSectionId = 'home';

export function isValidNavSection(value: string): value is NavSectionId {
  return MAIN_NAVIGATION.some((item) => item.id === value);
}

export function getNavItem(id: NavSectionId): NavItemConfig {
  return MAIN_NAVIGATION.find((item) => item.id === id) ?? MAIN_NAVIGATION[0];
}
