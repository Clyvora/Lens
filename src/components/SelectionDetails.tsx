import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { JsonValue } from "../lib";

export interface DataSelection {
  path: string;
  value: JsonValue;
}

export function SelectionDetails({ selection }: { selection: DataSelection }) {
  const [copied, setCopied] = useState("");
  const { value, path } = selection;
  const type =
    value === null
      ? "Empty (null)"
      : Array.isArray(value)
        ? "List"
        : typeof value === "object"
          ? "Object"
          : typeof value === "string"
            ? "Text"
            : typeof value === "number"
              ? "Number"
              : "True or false";
  const count = Array.isArray(value)
    ? value.length
    : value && typeof value === "object"
      ? Object.keys(value).length
      : null;
  const preview = Array.isArray(value)
    ? (value[0] ?? [])
    : value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).slice(0, 5))
      : value;
  async function copy(kind: string) {
    try {
      await navigator.clipboard.writeText(
        kind === "Path" ? path : JSON.stringify(value, null, 2),
      );
      setCopied(kind);
    } catch {
      setCopied("Copy failed");
    }
  }
  return (
    <div className="selection-details">
      <dl>
        <div>
          <dt>Type</dt>
          <dd>{type}</dd>
        </div>
        {count !== null && (
          <div>
            <dt>{type === "List" ? "Items" : "Fields"}</dt>
            <dd>{count}</dd>
          </div>
        )}
        <div>
          <dt>Path</dt>
          <dd className="selection-path">{path}</dd>
        </div>
      </dl>
      <div className="selection-copy">
        <button className="quiet" onClick={() => void copy("Value")}>
          {copied === "Value" ? <Check size={14} /> : <Copy size={14} />} Copy
          value
        </button>
        <button className="quiet" onClick={() => void copy("Path")}>
          {copied === "Path" ? <Check size={14} /> : <Copy size={14} />} Copy
          path
        </button>
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? `${copied}${copied === "Copy failed" ? "" : " copied"}` : ""}
      </span>
      <pre className="selection-preview">
        {JSON.stringify(preview, null, 2)?.slice(0, 1600)}
      </pre>
    </div>
  );
}
