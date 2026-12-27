import {
  Award,
  BookOpen,
  CakeSlice,
  Compass,
  Droplets,
  Gamepad2,
  GraduationCap,
  Home,
  IceCreamCone,
  Layers,
  Milk,
  Package,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  User,
  Wheat,
} from 'lucide-react';
import type { NavItemConfig } from '../../config/navigation';
import type { Achievement, GameModule, ProductCategory } from '../../types/domain';

interface NavIconProps {
  name: NavItemConfig['iconName'];
  className?: string;
  strokeWidth?: number;
}

export function NavIcon({ name, className = 'w-5 h-5', strokeWidth = 1.9 }: NavIconProps) {
  switch (name) {
    case 'home':
      return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'graduation':
      return <GraduationCap className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'award':
      return <Award className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'package':
      return <Package className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'gamepad':
      return <Gamepad2 className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'trophy':
      return <Trophy className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'user':
      return <User className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}

export function CategoryIcon({
  name,
  className = 'w-5 h-5',
  strokeWidth = 1.8,
}: {
  name: ProductCategory['iconName'];
  className?: string;
  strokeWidth?: number;
}) {
  switch (name) {
    case 'yogurt':
      return <Droplets className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cheese':
      return <Layers className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'milk':
      return <Milk className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cream':
      return <Sparkles className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'ice_cream':
      return <IceCreamCone className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'confectionery':
      return <CakeSlice className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'bread':
      return <Wheat className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'other':
      return <Package className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}

export function GameIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: GameModule['iconName'];
  className?: string;
}) {
  switch (name) {
    case 'layers':
      return <Layers className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'scale':
      return <Scale className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} strokeWidth={1.8} aria-hidden="true" />;
  }
}

export function AchievementIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: Achievement['iconName'];
  className?: string;
}) {
  switch (name) {
    case 'book':
      return <BookOpen className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'award':
      return <Award className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'target':
      return <Target className={className} strokeWidth={1.8} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={className} strokeWidth={1.8} aria-hidden="true" />;
  }
}
