import { cloneElement, isValidElement, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ShareData, tryNativeShare } from "@/lib/share";

type SharePopoverProps = {
  url: string;
  shareData?: ShareData;
  children: React.ReactNode;
};

export default function SharePopover({ url, shareData, children }: SharePopoverProps) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!copied) return;
    const handle = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(handle);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied to clipboard.");
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const handleTriggerClick = async (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    const data = shareData ?? { url };
    const shared = await tryNativeShare(data);
    if (shared) return;
    setOpen(true);
  };

  const trigger = isValidElement(children)
    ? cloneElement(children, {
        onClick: async (event: React.MouseEvent<HTMLElement>) => {
          if (children.props.onClick) {
            children.props.onClick(event);
          }
          if (event.defaultPrevented) return;
          await handleTriggerClick(event);
        },
      })
    : children;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Share
          </div>
          <div className="flex items-center gap-2">
            <Input
              ref={inputRef}
              value={url}
              readOnly
              onFocus={() => inputRef.current?.select()}
              className="h-9 text-xs"
            />
            <Button
              type="button"
              onClick={handleCopy}
              className="bg-coral hover:bg-coral/90 text-white"
              size="sm"
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Anyone with this link can view the post.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
