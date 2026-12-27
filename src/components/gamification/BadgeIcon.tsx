import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Flame,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import type { BadgeIconName } from '../../types/domain';

export function BadgeIcon({
  name,
  className = 'h-5 w-5',
  strokeWidth = 1.9,
}: {
  name: BadgeIconName;
  className?: string;
  strokeWidth?: number;
}) {
  switch (name) {
    case 'book':
      return <BookOpen className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'award':
      return <Award className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'target':
      return <Target className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'flame':
      return <Flame className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'check_circle':
      return <CheckCircle2 className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'trophy':
      return <Trophy className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'layers':
      return <Layers className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}
