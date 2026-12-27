interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Refined geometric monogram for BARGONJ (بارگُنج) representing a structured treasure vault of product knowledge.
 */
export function BrandMark({ size = 34, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="40" height="40" rx="11" fill="#9E1B24" />
      <path
        d="M20 8.5L30.5 14.5V25.5L20 31.5L9.5 25.5V14.5L20 8.5Z"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M20 8.5V20M20 20L30.5 14.5M20 20L9.5 14.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M20 20L20 31.5" stroke="#FCE7D2" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="20" cy="20" r="3.2" fill="#E07630" stroke="#FFFFFF" strokeWidth="1.4" />
    </svg>
  );
}
