// <vxmz-signature>: shared VXMZ footer, loaded from https://thevxmzstudio.vercel.app/kit/signature.js
import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "vxmz-signature": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        product?: string; version?: string; accent?: string; icon?: string; home?: string; back?: string; "back-label"?: string;
      };
    }
  }
}
