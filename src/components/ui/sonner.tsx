import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="top-center"
      // Sonner's default container sets `width: 100%` inline on a fixed element.
      // On a viewport with a vertical scrollbar that measured wider than the
      // layout viewport (469px inside 390px), which made narrow phone screens pan sideways.
      // Clamping with the viewport units keeps it inside the visual viewport.
      className="toaster group"
      style={{ width: '100dvw', maxWidth: '100dvw' }}
      toastOptions={{
        style: { pointerEvents: "auto" },
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
