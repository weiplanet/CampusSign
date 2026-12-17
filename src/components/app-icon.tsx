import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

type AppIconProps = {
  icon: IconSvgElement;
  size?: number;
  className?: string;
};

export function AppIcon({ icon, size = 18, className }: AppIconProps) {
  return <HugeiconsIcon aria-hidden="true" className={className ? `app-icon ${className}` : "app-icon"} icon={icon} size={size} strokeWidth={1.8} />;
}
