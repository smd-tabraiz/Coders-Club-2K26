const SIZE_CLASSES = {
  xs: 'w-8 h-8',
  sm: 'w-9 h-9',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
};

/**
 * Renders the official Coders Club emblem from /codersclub-logo.png inside a
 * clean white circular frame so it remains crisp across both dark and light UI surfaces.
 */
const ClubLogo = ({ size = 'md', alt = 'Coders Club GPREC Logo', className = '' }) => {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  return (
    <img
      src="/codersclub-logo.png"
      alt={alt}
      className={`${sizeClass} rounded-full bg-white object-contain shadow-lg ring-1 ring-slate-200/60 dark:ring-white/20 flex-shrink-0 ${className}`}
    />
  );
};

export default ClubLogo;
