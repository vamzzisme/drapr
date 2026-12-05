import type { SVGProps } from "react";
import { Footprints, Gem, Glasses, Handbag, Shirt, Watch } from "lucide-react";

/* Lucide has no trousers, dress, jacket, cap or belt, so those five are drawn here in the same 24px, 2px-stroke style. */
const base = {
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const Trousers = (props: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...props}>
    <path d="M6 3h12l1 18h-5l-2-11-2 11H5z" />
    <path d="M6 6h12" />
  </svg>
);
const Dress = (props: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...props}>
    <path d="M9 2v4l-1.5 4L4 21h16l-3.5-11L15 6V2" />
    <path d="M9 6h6" />
    <path d="M7.5 10h9" />
  </svg>
);
const Jacket = (props: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...props}>
    <path d="M9 3 4 5.5 3 20h5V9" />
    <path d="M15 3l5 2.5L21 20h-5V9" />
    <path d="M9 3l3 5 3-5" />
    <path d="M12 8v13" />
    <path d="M8 21h8" />
  </svg>
);
const Cap = (props: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...props}>
    <path d="M3 16a7 7 0 0 1 14 0" />
    <path d="M2 16h20" />
    <path d="M10 9V7.5" />
    <path d="M10 9c-1.5 2-2 4.5-2 7" />
  </svg>
);

const Belt = (props: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...props}>
    <path d="M2 9h6M16 9h6M2 15h6M16 15h6" />
    <rect x="8" y="6" width="8" height="12" rx="2" />
    <path d="M12 12h4" />
  </svg>
);

const ICONS = {
  tops: Shirt,
  bottoms: Trousers,
  dresses: Dress,
  outerwear: Jacket,
  footwear: Footprints,
  caps: Cap,
  eyewear: Glasses,
  bags: Handbag,
  jewellery: Gem,
  watches: Watch,
  accessories: Belt,
} as const;

/** The icon for a wardrobe category. */
export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const Icon = ICONS[category as keyof typeof ICONS] ?? Shirt;
  return <Icon className={className} aria-hidden />;
}
