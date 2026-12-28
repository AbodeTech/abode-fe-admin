"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { AlertCircle, Check, FileText, Loader2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { useCreateLayout, useLayoutFileUpload } from "../../hooks/use-estate-layouts";
import {
  BAD_FILE_MESSAGE,
  LAYOUT_ACCEPT,
  LAYOUT_FILE_TYPES_TEXT,
  LAYOUT_MAX_BYTES,
  checkLayoutFile,
  fileNameFromUrl,
  layoutErrorMessage,
  layoutFileKind,
} from "../../lib/layout-plan";

type Source = { kind: "file"; file: File } | { kind: "documents"; url: string };

/**
 * A2 → A3: pick the plan, upload it, and let the backend read it. Nothing is
 * written to blocks or plots. The read is synchronous, so "Reading the plan"
 * stays up until the draft comes back, then the review page opens.
 */
export function LayoutUploadDialog({
  assetId,
  estateName,
  nextVersion,
  documentsUrl,
  open,
  onOpenChange,
}: {
  assetId: string;
  estateName: string;
  nextVersion: number;
  /** The layout already saved under the estate's documents, if any. */
  documentsUrl?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useLayoutFileUpload();
  const create = useCreateLayout(assetId);

  const busy = upload.isPending || create.isPending;
  const uploaded = upload.isSuccess || source?.kind === "documents";

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    maxSize: LAYOUT_MAX_BYTES,
    accept: LAYOUT_ACCEPT,
    disabled: busy,
    onDrop: (accepted, rejected) => {
      upload.reset();
      create.reset();
      if (rejected.length > 0 || accepted.length === 0) {
        setSource(null);
        setError(rejected[0] ? `${rejected[0].file.name} · ${formatBytes(rejected[0].file.size)}\n${BAD_FILE_MESSAGE}` : BAD_FILE_MESSAGE);
        return;
      }
      const file = accepted[0];
      const problem = checkLayoutFile(file);
      setError(problem ? `${file.name} · ${formatBytes(file.size)}\n${problem}` : null);
      setSource(problem ? null : { kind: "file", file });
    },
  });

  const reset = () => {
    setSource(null);
    setError(null);
    upload.reset();
    create.reset();
  };

  const submit = async () => {
    if (!source) return;
    setError(null);
    try {
      let url: string;
      let name: string;
      if (source.kind === "file") {
        url = await upload.mutateAsync(source.file);
        name = source.file.name;
      } else {
        url = source.url;
        name = fileNameFromUrl(source.url);
      }
      const kind = layoutFileKind(name);
      await create.mutateAsync({ file_url: url, file_name: name, ...(kind ? { file_kind: kind } : {}) });
      reset();
      onOpenChange(false);
      router.push(`/assets/${assetId}/blocks/layout-plan`);
    } catch (err) {
      setError(layoutErrorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {busy ? (
          <>
            <DialogHeader>
              <DialogTitle>Reading the plan</DialogTitle>
              <DialogDescription>This can take about a minute. Keep this window open.</DialogDescription>
            </DialogHeader>
            <ul className="space-y-2 text-sm">
              <ProgressRow done={uploaded} active={upload.isPending}>
                File uploaded
              </ProgressRow>
              <ProgressRow done={false} active={create.isPending}>
                Tracing plot shapes, reading labels and beacons
              </ProgressRow>
              <ProgressRow done={false} active={create.isPending}>
                Matching to blocks and plots
              </ProgressRow>
            </ul>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Upload layout plan</DialogTitle>
              <DialogDescription>
                {estateName} · becomes Version {nextVersion} (draft)
              </DialogDescription>
            </DialogHeader>

            <div
              {...getRootProps()}
              className={cn(
                "cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors",
                isDragActive ? "border-foreground bg-muted" : "border-border hover:bg-muted/50"
              )}
            >
              <input {...getInputProps()} />
              <Upload className="mx-auto mb-2 h-6 w-6 text-muted-foreground" aria-hidden />
              <p className="text-sm font-medium">Drag the plan here or browse</p>
              <p className="text-xs text-muted-foreground">{LAYOUT_FILE_TYPES_TEXT} · up to 25 MB</p>
            </div>

            {source?.kind === "file" ? (
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{source.file.name}</span>
                <span className="text-xs text-muted-foreground">{formatBytes(source.file.size)}</span>
              </div>
            ) : null}

            {documentsUrl ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSource({ kind: "documents", url: documentsUrl });
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted/50",
                  source?.kind === "documents" && "border-foreground"
                )}
              >
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">Use {fileNameFromUrl(documentsUrl)}</span>
                  <span className="block text-xs text-muted-foreground">Already saved under the estate&apos;s documents</span>
                </span>
                {source?.kind === "documents" ? <Check className="h-4 w-4" aria-hidden /> : null}
              </button>
            ) : null}

            {error ? (
              <div className="flex gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <p className="whitespace-pre-line">{error}</p>
              </div>
            ) : null}

            <p className="text-xs text-muted-foreground">
              The surveyor&apos;s CAD file (DXF) gives the closest match and exact sizes. A PDF or photo works but needs more
              checking.
            </p>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!source} onClick={submit}>
                Upload and read
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ProgressRow({ done, active, children }: { done: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <li className={cn("flex items-center gap-2", !done && !active && "text-muted-foreground")}>
      {done ? (
        <Check className="h-4 w-4 text-emerald-600" aria-hidden />
      ) : active ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <span className="inline-block h-4 w-4 rounded-full border" aria-hidden />
      )}
      {children}
    </li>
  );
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / 1024 / 1024)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
