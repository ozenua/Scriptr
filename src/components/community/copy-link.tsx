"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button, inputClass, cx } from "@/components/ui";

/** Shows an invite link with Copy and (where the device supports it) Share. */
export function CopyLink({ path, label, shareText }: { path: string; label: string; shareText: string }) {
  const [url, setUrl] = useState(path);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setUrl(location.origin + path);
    setCanShare(typeof navigator.share === "function");
  }, [path]);
  return (
    <div className="flex flex-wrap gap-2">
      <label className="sr-only" htmlFor={`link-${path}`}>{label}</label>
      <input id={`link-${path}`} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className={cx(inputClass, "h-10 min-w-0 flex-1 font-mono text-xs")} />
      <Button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copied" : "Copy"}
      </Button>
      {canShare ? (
        <Button type="button" onClick={() => navigator.share({ title: "Scriptr", text: shareText, url }).catch(() => undefined)}>
          <Share2 className="size-4" /> Share
        </Button>
      ) : null}
    </div>
  );
}
