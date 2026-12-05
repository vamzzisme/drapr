import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="bottom-center"
      // Sits clear of the fixed header and of mobile safe areas.
      offset={32}
      mobileOffset={20}
      duration={4000}
      gap={8}
      toastOptions={{
        style: { width: "auto", maxWidth: "min(26rem, calc(100vw - 2rem))" },
        classNames: {
          toast:
            "group toast ui-label items-center gap-3 rounded-2xl border-0 bg-foreground/95 py-3 pl-3 pr-4 text-background shadow-[0_18px_40px_-14px_rgb(0_0_0/0.45)] backdrop-blur-xl",
          title: "ui-label text-[0.85rem] leading-snug text-background",
          description: "copy-sm mt-0.5 text-[0.78rem] leading-snug text-background/65",
          icon: "m-0 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background/10 text-accent [&>svg]:h-4 [&>svg]:w-4",
          actionButton: "micro !rounded-full !bg-accent !px-3 !py-1.5 !text-accent-foreground",
          cancelButton: "micro !rounded-full bg-transparent px-2 py-1 text-background/70",
          closeButton: "rounded-full border-background/30 bg-foreground text-background",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
