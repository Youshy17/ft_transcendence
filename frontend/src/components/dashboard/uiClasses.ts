/* Tailwind class lists shared by the dashboard (theme in index.css). WorkspaceUi.tsx builds its components from them,
   and pages use them on their own elements for the same look.
   A few plain class names stay as hooks for page CSS that resizes them in some places: workspace-button, workspace-button-row, workspace-error. */

export const linkText = '[&_a]:font-[650] [&_a]:text-green';

export const ui = {
  card: 'min-w-0 rounded-card border border-line bg-white shadow-card',
  panelPadding: 'p-[18px] phone:p-4 small-phone:p-[13px]',
  panelText: `my-3 text-xs text-muted ${linkText}`,
  error: 'workspace-error mt-2.5 rounded-panel border border-danger-line bg-danger-soft px-3 py-2.5 text-xs leading-[1.5] text-danger',
  buttonRow: 'workspace-button-row mt-3.5 flex flex-wrap items-center gap-2.5',
};

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

// Pill buttons with 44px targets; lime for the main action. Colours are per variant, so no two classes set the same property.
const buttonSizes = {
  default: 'inline-flex min-h-11 gap-[7px] px-[17px] py-2.5 small-phone:px-3.5',
  icon: 'inline-grid size-[38px] min-h-[38px] min-w-[38px] place-items-center p-0',
};
export type ButtonSize = keyof typeof buttonSizes;

const buttonBase = 'workspace-button cursor-pointer items-center justify-center rounded-full border '
  + 'text-sm leading-[1.2] font-bold whitespace-nowrap no-underline [&_svg]:flex-none '
  + 'transition-[background-color,border-color,color,box-shadow,translate,scale] duration-200 ease-[ease] '
  + 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green '
  + 'disabled:cursor-not-allowed disabled:border-edge disabled:bg-disabled disabled:text-disabled-ink disabled:shadow-none '
  + 'aria-busy:cursor-wait aria-busy:before:size-[13px] aria-busy:before:animate-busy aria-busy:before:rounded-full '
  + 'aria-busy:before:border-2 aria-busy:before:border-current aria-busy:before:border-r-transparent '
  + 'motion-reduce:translate-none! motion-reduce:scale-none! motion-reduce:aria-busy:before:[animation-duration:2s]';
const pressed = 'not-disabled:active:scale-[0.98] not-disabled:active:shadow-none';
const buttonVariants: Record<ButtonVariant, string> = {
  secondary: `border-control bg-white text-green shadow-button not-disabled:hover:border-green not-disabled:hover:bg-hover-soft not-disabled:hover:shadow-button-hover ${pressed}`,
  primary: 'border-lime bg-lime text-on-lime shadow-lime not-disabled:hover:-translate-y-px not-disabled:hover:border-lime-hover not-disabled:hover:bg-lime-hover '
    + 'not-disabled:hover:shadow-lime-hover not-disabled:active:translate-y-px not-disabled:active:shadow-lime-press aria-busy:bg-lime aria-busy:text-on-lime aria-busy:opacity-85',
  danger: `border-danger-line bg-white text-danger shadow-button not-disabled:hover:border-danger not-disabled:hover:bg-danger-soft not-disabled:hover:text-danger-hover not-disabled:hover:shadow-button-hover ${pressed}`,
  ghost: `border-transparent bg-surface text-green shadow-none not-disabled:hover:border-control not-disabled:hover:bg-selected ${pressed}`,
};
export const buttonClass = (variant: ButtonVariant = 'secondary', className = '', size: ButtonSize = 'default') =>
  `${buttonBase} ${buttonSizes[size]} ${buttonVariants[variant]} ${className}`.trim();

