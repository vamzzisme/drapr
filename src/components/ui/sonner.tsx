import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="top-center"
      // Clears the fixed header so toasts never sit over the navigation.
      offset={88}
      mobileOffset={72}
      duration={4000}
      gap={8}
      toastOptions={{
        style: { width: "auto", maxWidth: "min(26rem, calc(100vw - 2rem))" },
        classNames: {
          toast:
            "group toast micro items-start gap-2 rounded-none border border-foreground bg-foreground px-3 py-2 text-background shadow-none",
          title: "micro text-[0.68rem] leading-snug text-background",
          description: "copy-sm mt-0.5 text-[0.72rem] leading-snug text-background/70",
          icon: "text-accent [&>svg]:h-3.5 [&>svg]:w-3.5",
          actionButton: "micro rounded-none bg-background px-2 py-1 text-foreground",
          cancelButton: "micro rounded-none bg-transparent px-2 py-1 text-background/70",
          closeButton: "rounded-none border-background/30 bg-foreground text-background",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
