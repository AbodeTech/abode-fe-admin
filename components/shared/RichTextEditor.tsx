"use client";

import dynamic from "next/dynamic";
import DOMPurify from "dompurify";
import "react-quill-new/dist/quill.snow.css";

import { cn } from "@/lib/utils";

/** Quill touches `document` on import, so it only ever loads in the browser. */
const ReactQuill = dynamic(() => import("react-quill-new"), {
  ssr: false,
  loading: () => <div className="h-40 animate-pulse rounded-md border bg-muted/30" />,
});

/**
 * Only what the learner app styles (features/shared/course-content in abode-fe-v2): headings
 * (two sizes), paragraphs, bold, italic, underline, bullet and numbered lists, links. Add a
 * format here only together with its style there, or it reads as plain text to the learner.
 */
const TOOLBAR = [
  [{ header: [2, 3, false] }],
  ["bold", "italic", "underline"],
  [{ list: "ordered" }, { list: "bullet" }],
  ["link"],
  ["clean"],
];
const FORMATS = ["header", "bold", "italic", "underline", "list", "link"];

/**
 * What Quill hands back, made fit to store. Quill 2's semantic HTML turns every space into
 * `&nbsp;`, which would stop the text wrapping on the learner page, so those go back to spaces.
 */
export function normaliseRichText(html: string): string {
  return html.replace(/&nbsp;/g, " ").trim();
}

/** True when the editor holds no words — Quill leaves `<p></p>` or `<p><br></p>` behind. */
export function isRichTextEmpty(html: string | null | undefined): boolean {
  return !(html ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

/** Stored lesson HTML, cleaned for showing in the admin (the learner app cleans it the same way). */
export function sanitiseRichText(html: string): string {
  return DOMPurify.sanitize(html);
}

/** The classes the learner app uses for lesson text, so the admin preview looks the same. */
export const RICH_TEXT_PREVIEW_CLASSES = cn(
  "text-sm leading-relaxed text-foreground/90",
  "[&_p]:mb-2 last:[&_p]:mb-0",
  // A blank line the admin leaves is an empty paragraph; give it a line's height so it shows.
  "[&_p:empty]:min-h-[1.5em]",
  "[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold first:[&_h2]:mt-0",
  "[&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold first:[&_h3]:mt-0",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4",
  "[&_strong]:font-semibold",
  "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1",
);

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md [&_.ql-toolbar]:rounded-t-md [&_.ql-container]:rounded-b-md",
        "[&_.ql-editor]:min-h-[140px] [&_.ql-editor]:text-sm [&_.ql-container]:font-[inherit]",
        "[&_.ql-editor_h2]:text-lg [&_.ql-editor_h2]:font-semibold [&_.ql-editor_h3]:text-base [&_.ql-editor_h3]:font-semibold",
        className,
      )}
    >
      <ReactQuill
        theme="snow"
        value={value}
        // Passed through untouched: handing Quill back a changed value resets its cursor.
        // Callers run normaliseRichText when they save.
        onChange={onChange}
        modules={{ toolbar: TOOLBAR }}
        formats={FORMATS}
        placeholder={placeholder}
      />
    </div>
  );
}
