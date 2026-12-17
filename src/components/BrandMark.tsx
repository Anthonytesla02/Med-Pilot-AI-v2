interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'w-8 h-8' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" className="fill-teal-700 dark:fill-teal-600" />
      <path
        d="M18 7.5V28.5M7.5 18H28.5"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity="0.24"
      />
      <path
        d="M15.5 10.5H20.5V15.5H25.5V20.5H20.5V25.5H15.5V20.5H10.5V15.5H15.5V10.5Z"
        className="fill-white"
      />
      <circle cx="26.5" cy="9.5" r="2.5" className="fill-teal-300" />
    </svg>
  );
}
