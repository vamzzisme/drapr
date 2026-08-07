import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="top-center"
      offset={20}
      duration={4000}
      toastOptions={{
        classNames: {
          toast:
            "group toast micro items-start gap-3 rounded-none border border-foreground bg-foreground px-4 py-3 text-background shadow-none",
          title: "micro text-background",
          description: "copy-sm mt-1 text-background/70",
          icon: "text-accent",
          actionButton: "micro rounded-none bg-background px-3 py-1.5 text-foreground",
          cancelButton: "micro rounded-none bg-transparent px-3 py-1.5 text-background/70",
          closeButton: "rounded-none border-background/30 bg-foreground text-background",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
