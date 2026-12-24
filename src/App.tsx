import {
  ProfilePanel,
  PasteDialog,
  ConversionDialog,
} from "./components/Workbench";
import { StartScreen } from "./components/StartScreen";
import { ThemeToggle } from "./ThemeToggle";
import { MorphText } from "./MorphText";
import { ChoiceGroup } from "./ChoiceGroup";
import { SelectionDetails } from "./components/SelectionDetails";
import type { DataSelection } from "./components/SelectionDetails";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import {
  Check,
  ChevronDown,
  Clipboard,
  ClipboardPaste,
  Download,
  FolderOpen,
  Search,
  X,
} from "lucide-react";
import { CsvTable } from "./components/CsvTable";
import { JsonTree } from "./components/JsonTree";
import { DataWorkerClient } from "./lib/dataWorkerClient";
import type {
  CsvColumnInsight,
  CsvDelimiter,
  CsvEmptyMode,
  CsvLineEnding,
  JsonInsights,
  JsonValue,
  NestedJsonMode,
  ParseIssue,
} from "./lib";
import type {
  ConversionPayload,
  CsvQueryPayload,
  JsonSearchPayload,
  ParsedDocumentPayload,
} from "./workers/protocol";

type Format = "json" | "csv";

interface DocumentState {
  name: string;
  size: number;
  format: Format;
  mode: ParsedDocumentPayload["mode"];
  sourceText?: string;
  sourceBlob: Blob;
  json?: JsonValue;
  formattedJson?: string;
  columns?: string[];
  issues?: ParseIssue[];
  itemCount: number;
  csvInsights?: {
    columns: CsvColumnInsight[];
    totalEmptyCells: number;
    duplicateRows: number;
  };
  jsonInsights?: JsonInsights;
  jsonTableSources?: Array<{ id: string; label: string; rows: number }>;
}

const JSON_EXAMPLE = `[
  { "name": "Ada", "city": "London", "active": true, "skills": ["Research", "Design"] },
  { "name": "Grace", "city": "New York", "active": true, "skills": ["Engineering"] },
  { "name": "Linus", "city": "Helsinki", "active": false, "skills": ["Engineering", "Writing"] },
  { "name": "Margaret", "city": "Chicago", "active": true, "skills": ["Research"] }
]`;

const CSV_EXAMPLE = `name,category,status,hours,notes
Atlas,Design,Active,42,"Posters, flyers, and menus"
Beacon,Research,Paused,17,"Client said ""after the summer"""
Morrow,Engineering,Active,63,
Lumen,Operations,Review,8,Waiting for the final numbers`;

const LARGE_FILE_WARNING_BYTES = 10 * 1024 * 1024;
const DESKTOP_FILE_LIMIT_BYTES = 25 * 1024 * 1024;
const CONSTRAINED_FILE_LIMIT_BYTES = 10 * 1024 * 1024;
const CSV_PAGE_SIZE = 200;
const PREFERENCES_KEY = "clyvora-lens-preferences";

interface Preferences {
  jsonView: "tree" | "raw";
  showJsonPaths: boolean;
  delimiter: CsvDelimiter;
  newline: CsvLineEnding;
  nestedMode: NestedJsonMode;
  protectFormulas: boolean;
  exportScope: "all" | "filtered";
  inferCsvTypes: boolean;
  csvEmptyMode: CsvEmptyMode;
}

const DEFAULT_PREFERENCES: Preferences = {
  jsonView: "tree",
  showJsonPaths: false,
  delimiter: ",",
  newline: "\n",
  nestedMode: "stringify",
  protectFormulas: true,
  exportScope: "all",
  inferCsvTypes: true,
  csvEmptyMode: "empty",
};

let dataWorker = new DataWorkerClient();
if (import.meta.hot) {
  import.meta.hot.dispose(() => dataWorker.dispose());
}

function loadPreferences(): Preferences {
  try {
    const stored = globalThis.localStorage?.getItem(PREFERENCES_KEY);
    return stored
      ? { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) }
      : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

function fileLimitBytes() {
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  return mobile || (typeof memory === "number" && memory <= 4)
    ? CONSTRAINED_FILE_LIMIT_BYTES
    : DESKTOP_FILE_LIMIT_BYTES;
}

function fileLimitMessage(limit: number) {
  return `This file is too big to open here. The limit on this device is ${humanSize(limit)}.`;
}

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString()} ${value === 1 ? one : many}`;

function fileSummary(document: DocumentState) {
  const contents =
    document.format === "csv"
      ? `${count(document.itemCount, "row", "rows")} and ${count(document.columns?.length ?? 0, "column", "columns")}`
      : count(document.itemCount, "item", "items");
  return `${document.format.toUpperCase()} file with ${contents}, ${humanSize(document.size)}`;
}

function csvFindings(insights: DocumentState["csvInsights"] | null) {
  const found = [
    insights?.totalEmptyCells &&
      count(insights.totalEmptyCells, "empty cell", "empty cells"),
    insights?.duplicateRows &&
      count(insights.duplicateRows, "duplicate row", "duplicate rows"),
  ].filter(Boolean);
  return found.length
    ? `This table has ${found.join(" and ")}.`
    : "No empty cells or duplicate rows.";
}

function columnSummary(column: CsvColumnInsight) {
  const type = column.type[0].toUpperCase() + column.type.slice(1);
  const empty = column.emptyCount
    ? `, ${column.emptyCount.toLocaleString()} empty`
    : "";
  return `${type}, ${count(column.uniqueCount, "different value", "different values")}${empty}`;
}

const LargeTextView = memo(function LargeTextView({
  content,
  label,
}: {
  content: string;
  label: string;
}) {
  return (
    <textarea
      className="raw-view raw-textarea"
      value={content}
      readOnly
      wrap="off"
      spellCheck={false}
      aria-label={label}
    />
  );
});

function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const readRequestRef = useRef(0);
  const loadRequestRef = useRef(0);
  const csvRequestRef = useRef(0);
  const jsonSearchRequestRef = useRef(0);
  const conversionRequestRef = useRef(0);
  const pasteAttemptRef = useRef(0);
  const pasteWorkerRef = useRef<DataWorkerClient | null>(null);
  const [document, setDocument] = useState<DocumentState | null>(null);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState("");
  const [dragging, setDragging] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [pasteFormat, setPasteFormat] = useState<"auto" | Format>("auto");
  const [pasteError, setPasteError] = useState("");
  const [pasteIssue, setPasteIssue] = useState<ParseIssue | undefined>();
  const [pasteBusy, setPasteBusy] = useState(false);
  const [conversionError, setConversionError] = useState("");
  const [exportTab, setExportTab] = useState<"settings" | "preview">(
    "settings",
  );
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [query, setQuery] = useState("");
  const [workerQuery, setWorkerQuery] = useState("");
  const [filterColumn, setFilterColumn] = useState<string | null>(null);
  const [visibleCsvRows, setVisibleCsvRows] = useState(CSV_PAGE_SIZE);
  const [csvView, setCsvView] = useState<CsvQueryPayload>({
    rows: [],
    total: 0,
  });
  const [csvQueryPending, setCsvQueryPending] = useState(false);
  const [jsonSearch, setJsonSearch] = useState<{
    exactPaths: ReadonlySet<string>;
    branchPaths: ReadonlySet<string>;
    matches: number;
  }>({ exactPaths: new Set(), branchPaths: new Set(), matches: 0 });
  const [jsonSearchPending, setJsonSearchPending] = useState(false);
  const searchPending =
    query !== workerQuery || csvQueryPending || jsonSearchPending;
  const [sort, setSort] = useState<{
    column: string;
    direction: "asc" | "desc";
  } | null>(null);
  const [conversion, setConversion] = useState<
    (ConversionPayload & { name: string }) | null
  >(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [conversionBusy, setConversionBusy] = useState(false);
  const [jsonTableSource, setJsonTableSource] = useState("");
  const [selection, setSelection] = useState<DataSelection | null>(null);

  const clearSearch = useCallback(() => {
    setQuery("");
    setWorkerQuery("");
  }, []);

  const closePaste = useCallback(() => {
    pasteAttemptRef.current += 1;
    pasteWorkerRef.current?.dispose();
    pasteWorkerRef.current = null;
    setPasteBusy(false);
    setPasteOpen(false);
  }, []);

  const closeConversion = useCallback(() => {
    conversionRequestRef.current += 1;
    setConversionBusy(false);
    setConversion(null);
  }, []);

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(
        PREFERENCES_KEY,
        JSON.stringify(preferences),
      );
    } catch {
      // Preferences are optional; file contents are never stored.
    }
  }, [preferences]);

  useEffect(() => {
    const timeout = globalThis.setTimeout(() => setWorkerQuery(query), 140);
    return () => globalThis.clearTimeout(timeout);
  }, [query]);

  const conversionOpen = Boolean(conversion);
  const pendingFileOpen = Boolean(pendingFile);
  const anyModalOpen = conversionOpen || pendingFileOpen || pasteOpen;

  useEffect(() => () => pasteWorkerRef.current?.dispose(), []);

  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") {
        event.preventDefault();
        if (!anyModalOpen) inputRef.current?.click();
        return;
      }
      if (
        document?.mode === "inspect" &&
        !anyModalOpen &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "f"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (event.key === "Escape" && query && !anyModalOpen) {
        clearSearch();
        searchInputRef.current?.focus();
      }
    };
    globalThis.document.addEventListener("keydown", onShortcut);
    return () => globalThis.document.removeEventListener("keydown", onShortcut);
  }, [anyModalOpen, clearSearch, document, query]);

  useEffect(() => {
    if (!anyModalOpen) return;
    previousFocusRef.current = globalThis.document
      .activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter(
        (element) =>
          !element.hasAttribute("disabled") &&
          element.getClientRects().length > 0,
      );
    (
      dialogRef.current?.querySelector<HTMLElement>(".paste-editor") ??
      focusable()[0]
    )?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeConversion();
        setPendingFile(null);
        closePaste();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && globalThis.document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        globalThis.document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    globalThis.document.addEventListener("keydown", onKeyDown);
    return () => {
      globalThis.document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [anyModalOpen, closeConversion, closePaste]);

  // Also drops answers that are still on their way for the previous document.
  const resetInspectionState = () => {
    csvRequestRef.current += 1;
    jsonSearchRequestRef.current += 1;
    conversionRequestRef.current += 1;
    setCsvQueryPending(false);
    setJsonSearchPending(false);
    setConversionBusy(false);
    setConversionError("");
    setSelection(null);
    clearSearch();
    setFilterColumn(null);
    setSort(null);
    setConversion(null);
    setCopyState("idle");
    setCsvView({ rows: [], total: 0 });
    setJsonSearch({
      exactPaths: new Set(),
      branchPaths: new Set(),
      matches: 0,
    });
    setJsonTableSource("");
  };

  const closeDocument = () => {
    readRequestRef.current += 1;
    loadRequestRef.current += 1;
    dataWorker.dispose();
    dataWorker = new DataWorkerClient();
    setDocument(null);
    setError("");
    setProcessing("");
    resetInspectionState();
  };

  const loadSource = async (
    name: string,
    content: string | ArrayBuffer,
    sourceBlob: Blob,
    transfer: Transferable[] = [],
  ) => {
    const requestId = ++loadRequestRef.current;
    dataWorker.dispose();
    dataWorker = new DataWorkerClient();
    setDocument(null);
    resetInspectionState();
    setProcessing("Opening your file…");
    setError("");
    try {
      const payload = await dataWorker.request<ParsedDocumentPayload>(
        {
          type: "parse",
          filename: name,
          content,
        },
        transfer,
      );
      if (requestId !== loadRequestRef.current) return;
      setDocument({ name, size: sourceBlob.size, sourceBlob, ...payload });
      setJsonTableSource(payload.jsonTableSources?.[0]?.id ?? "");
      setError("");
    } catch (cause) {
      if (requestId !== loadRequestRef.current) return;
      setDocument(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "This file could not be opened.",
      );
    } finally {
      if (requestId === loadRequestRef.current) setProcessing("");
    }
  };

  const loadContent = (name: string, content: string) => {
    readRequestRef.current += 1;
    const blob = new Blob([content], { type: "text/plain" });
    const limit = fileLimitBytes();
    if (blob.size > limit) {
      setError(fileLimitMessage(limit));
      return Promise.resolve();
    }
    return loadSource(name, content, blob);
  };

  const readFile = async (file: File) => {
    if (!/\.(json|csv)$/i.test(file.name)) {
      setError("Lens can only open .json and .csv files.");
      return;
    }
    const limit = fileLimitBytes();
    if (file.size > limit) {
      setPendingFile(null);
      setError(fileLimitMessage(limit));
      return;
    }
    if (file.size > LARGE_FILE_WARNING_BYTES) {
      setPendingFile(file);
      return;
    }
    setDocument(null);
    resetInspectionState();
    setProcessing("Opening your file…");
    const readRequestId = ++readRequestRef.current;
    try {
      const buffer = await file.arrayBuffer();
      if (readRequestId !== readRequestRef.current) return;
      await loadSource(file.name, buffer, file, [buffer]);
    } catch {
      if (readRequestId !== readRequestRef.current) return;
      setProcessing("");
      setError(
        "Your browser could not read this file. Check that it still exists, then try again.",
      );
    }
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) readFile(file);
    event.target.value = "";
  };

  const hasFiles = (event: DragEvent) =>
    event.dataTransfer.types.includes("Files");

  const onDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    if (!anyModalOpen) setDragging(true);
  };

  // Always claim dragged files, or the browser leaves the page to show them.
  const onDragOver = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault();
  };

  const onDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const onDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !anyModalOpen) void readFile(file);
  };

  const openPaste = () => {
    setPasteError("");
    setPasteIssue(undefined);
    setPasteOpen(true);
  };

  const openExample = (format: Format) =>
    void loadContent(
      format === "json" ? "people.json" : "projects.csv",
      format === "json" ? JSON_EXAMPLE : CSV_EXAMPLE,
    );

  const inspectPastedData = async () => {
    const trimmed = pasteValue.trim();
    if (!trimmed || pasteBusy) return;
    setPasteError("");
    setPasteIssue(undefined);
    if (new Blob([pasteValue]).size > fileLimitBytes()) {
      setPasteError(fileLimitMessage(fileLimitBytes()));
      return;
    }
    setPasteBusy(true);
    const attempt = ++pasteAttemptRef.current;
    const pasteWorker = new DataWorkerClient();
    pasteWorkerRef.current = pasteWorker;
    try {
      const payload = await pasteWorker.request<ParsedDocumentPayload>({
        type: "parse",
        filename: "pasted-data",
        content: pasteValue,
        format: pasteFormat,
      });
      if (attempt !== pasteAttemptRef.current) return;
      pasteWorkerRef.current = null;
      readRequestRef.current += 1;
      loadRequestRef.current += 1;
      setProcessing("");
      dataWorker.dispose();
      dataWorker = pasteWorker;
      resetInspectionState();
      setDocument({
        name: `pasted-data.${payload.format}`,
        size: new Blob([pasteValue]).size,
        sourceBlob: new Blob([pasteValue]),
        ...payload,
      });
      setJsonTableSource(payload.jsonTableSources?.[0]?.id ?? "");
      setError("");
      closePaste();
    } catch (cause) {
      pasteWorker.dispose();
      if (attempt !== pasteAttemptRef.current) return;
      setPasteError(
        cause instanceof Error
          ? cause.message
          : "Lens could not read this data.",
      );
      setPasteIssue((cause as { issue?: ParseIssue }).issue);
    } finally {
      if (attempt === pasteAttemptRef.current) setPasteBusy(false);
    }
  };

  useEffect(
    () => setVisibleCsvRows(CSV_PAGE_SIZE),
    [document, workerQuery, filterColumn, sort],
  );

  useEffect(() => {
    if (document?.format !== "csv") return;
    const requestId = ++csvRequestRef.current;
    setCsvQueryPending(true);
    dataWorker
      .request<CsvQueryPayload>({
        type: "queryCsv",
        query: workerQuery,
        column: filterColumn,
        sort,
        limit: visibleCsvRows,
      })
      .then((result) => {
        if (requestId === csvRequestRef.current) setCsvView(result);
      })
      .catch((cause) => {
        if (requestId === csvRequestRef.current)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not filter this CSV.",
          );
      })
      .finally(() => {
        if (requestId === csvRequestRef.current) setCsvQueryPending(false);
      });
  }, [document, filterColumn, sort, visibleCsvRows, workerQuery]);

  useEffect(() => {
    if (document?.format !== "json" || document.mode === "source") return;
    const requestId = ++jsonSearchRequestRef.current;
    if (!workerQuery.trim()) {
      setJsonSearch({
        exactPaths: new Set(),
        branchPaths: new Set(),
        matches: 0,
      });
      setJsonSearchPending(false);
      return;
    }
    setJsonSearchPending(true);
    dataWorker
      .request<JsonSearchPayload>({ type: "searchJson", query: workerQuery })
      .then((result) => {
        if (requestId !== jsonSearchRequestRef.current) return;
        setJsonSearch({
          exactPaths: new Set(result.exactPaths),
          branchPaths: new Set(result.branchPaths),
          matches: result.matches,
        });
      })
      .catch((cause) => {
        if (requestId === jsonSearchRequestRef.current)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not search this JSON.",
          );
      })
      .finally(() => {
        if (requestId === jsonSearchRequestRef.current)
          setJsonSearchPending(false);
      });
  }, [document, workerQuery]);

  const cycleSort = useCallback((column: string) => {
    setSort((current) =>
      !current || current.column !== column
        ? { column, direction: "asc" }
        : current.direction === "asc"
          ? { column, direction: "desc" }
          : null,
    );
  }, []);

  const showMoreCsvRows = useCallback(
    () => setVisibleCsvRows((count) => count + CSV_PAGE_SIZE),
    [],
  );

  const formattedJson = document?.formattedJson ?? "";
  const csvInsights = document?.csvInsights ?? null;
  const jsonTableSources = document?.jsonTableSources ?? [];
  const csvIssueSummary = useMemo(() => {
    if (document?.format !== "csv" || !document.issues?.length) return [];
    const grouped = new Map<string, { message: string; count: number }>();
    for (const issue of document.issues) {
      const key = issue.code ?? issue.message;
      const existing = grouped.get(key);
      if (existing) existing.count += 1;
      else grouped.set(key, { message: issue.message, count: 1 });
    }
    return [...grouped.values()];
  }, [document]);

  const searchCount = searchPending
    ? "Searching…"
    : document?.format === "csv"
      ? count(csvView.total, "row", "rows")
      : count(jsonSearch.matches, "match", "matches");

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    setTimeout(() => setCopyState("idle"), 1800);
  };

  const downloadOriginal = () => {
    if (!document) return;
    downloadBlob(
      document.sourceBlob,
      `${baseName(document.name)}.${document.format}`,
    );
  };

  const downloadFormatted = () => {
    if (!document?.formattedJson) return;
    downloadBlob(
      new Blob([document.formattedJson], { type: "application/json" }),
      `${baseName(document.name)}-formatted.json`,
    );
  };

  const convert = async (
    nextPreferences: Preferences = preferences,
    nextJsonTableSource = jsonTableSource,
  ) => {
    if (!document || document.mode === "source") return;
    const requestId = ++conversionRequestRef.current;
    setConversionBusy(true);
    setConversionError("");
    setError("");
    try {
      const result = await dataWorker.request<ConversionPayload>({
        type: "convert",
        sourceFormat: document.format,
        exportScope: nextPreferences.exportScope,
        query: workerQuery,
        column: filterColumn,
        sort,
        delimiter: nextPreferences.delimiter,
        newline: nextPreferences.newline,
        nestedMode: nextPreferences.nestedMode,
        protectFormulas: nextPreferences.protectFormulas,
        jsonTableSource: nextJsonTableSource,
        inferCsvTypes: nextPreferences.inferCsvTypes,
        csvEmptyMode: nextPreferences.csvEmptyMode,
      });
      if (requestId !== conversionRequestRef.current) return;
      setConversion({
        ...result,
        name: `${baseName(document.name)}.${result.format}`,
      });
    } catch (cause) {
      if (requestId === conversionRequestRef.current) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Could not convert this file.";
        setConversionError(message);
        if (!conversion) setError(message);
      }
    } finally {
      if (requestId === conversionRequestRef.current) setConversionBusy(false);
    }
  };

  const updateConversionPreference = (patch: Partial<Preferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    void convert(next);
  };

  const updateJsonSource = (source: string) => {
    setJsonTableSource(source);
    void convert(preferences, source);
  };

  return (
    <main
      className={document ? "document-open" : ""}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="app-surface" inert={anyModalOpen}>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept=".json,.csv,application/json,text/csv"
          aria-label="Choose a JSON or CSV file"
          onChange={onFile}
          tabIndex={-1}
        />
        <header className="topbar">
          <a
            href={document ? "#workspace" : "#top"}
            className="brand"
            aria-label="Clyvora Lens"
          >
            <span className="brand-tile">
              <img src="/lens-mark.svg" alt="" width="34" height="34" />
            </span>
            Lens
          </a>
          <nav aria-label="Clyvora">
            <a href="https://www.clyvora.tech/#apps">More from Clyvora</a>
          </nav>
          <ThemeToggle />
        </header>

        {!document && !processing && (
          <StartScreen
            error={error}
            onDismissError={() => setError("")}
            onOpen={() => inputRef.current?.click()}
            onPaste={openPaste}
            onExample={openExample}
          />
        )}

        {processing && (
          <div className="loading" role="status">
            <span className="loading-lens">
              <img src="/lens-mark.svg" alt="" />
            </span>
            {processing}
            <button type="button" className="quiet" onClick={closeDocument}>
              Cancel
            </button>
          </div>
        )}

        {document && (
          <section
            id="workspace"
            className="workspace"
            aria-labelledby="workspace-title"
          >
            <div className="file-head">
              <div>
                <h1 id="workspace-title">{document.name}</h1>
                <p>{fileSummary(document)}</p>
              </div>
              <div className="file-actions">
                <button
                  type="button"
                  className="quiet"
                  aria-keyshortcuts="Control+O Meta+O"
                  onClick={() => inputRef.current?.click()}
                >
                  <FolderOpen size={17} aria-hidden="true" /> Open
                </button>
                <button type="button" className="quiet" onClick={openPaste}>
                  <ClipboardPaste size={17} aria-hidden="true" /> Paste
                </button>
                <button type="button" className="quiet" onClick={closeDocument}>
                  <X size={17} aria-hidden="true" /> Close
                </button>
                {document.mode === "source" ? (
                  <button
                    type="button"
                    className="primary"
                    onClick={downloadOriginal}
                  >
                    <Download size={17} aria-hidden="true" /> Download original
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => convert()}
                    disabled={
                      conversionBusy ||
                      searchPending ||
                      (document.format === "json" && !jsonTableSource)
                    }
                  >
                    {conversionBusy
                      ? "Converting…"
                      : `Convert to ${document.format === "json" ? "CSV" : "JSON"}`}
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="error-banner" role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            )}

            {csvIssueSummary.length > 0 && (
              <details className="note-banner">
                <summary>
                  {document.issues?.length === 1
                    ? "Lens found one problem in this file."
                    : `Lens found ${document.issues?.length.toLocaleString()} problems in this file.`}
                </summary>
                {csvIssueSummary.map((issue) => (
                  <p key={issue.message}>
                    {issue.message}
                    {issue.count > 1 &&
                      ` This happens ${issue.count.toLocaleString()} times.`}
                  </p>
                ))}
                <p>
                  Missing cells are shown as empty, and values without a heading
                  are left out.
                </p>
              </details>
            )}

            {document.mode === "source" && (
              <p className="note-banner" role="alert">
                This file has very large numbers, such as long IDs, that Lens
                may round. So you see the original text here, without the tree,
                search or CSV conversion. You can safely read it and download
                the original file.
              </p>
            )}

            {document.mode === "inspect" &&
              document.format === "json" &&
              jsonTableSources.length === 0 && (
                <p className="note-banner" role="note">
                  You can read this file, but not convert it to CSV. That needs
                  a list of objects, and this file has none.
                </p>
              )}

            {document.mode === "source" ? (
              <div className="viewer source-viewer">
                <LargeTextView
                  content={document.sourceText ?? ""}
                  label="Original JSON text"
                />
              </div>
            ) : (
              <div className="workspace-body">
                <div className="viewer">
                  <div className="tool-row">
                    <label className="search-box">
                      <Search size={18} aria-hidden="true" />
                      <input
                        aria-label="Search this file"
                        ref={searchInputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-keyshortcuts="Control+F Meta+F Escape"
                        placeholder={
                          document.format === "json"
                            ? "Search names and values"
                            : "Search rows"
                        }
                      />
                      <span className="search-count" aria-live="polite">
                        {query && searchCount}
                      </span>
                      {query && (
                        <button
                          type="button"
                          className="clear-search"
                          onClick={clearSearch}
                          aria-label="Clear search"
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      )}
                    </label>
                    {document.format === "csv" && (
                      <label>
                        <span className="sr-only">Filter column</span>
                        <select
                          value={JSON.stringify(filterColumn)}
                          onChange={(e) =>
                            setFilterColumn(JSON.parse(e.target.value))
                          }
                        >
                          <option value="null">All columns</option>
                          {document.columns?.map((column) => (
                            <option key={column} value={JSON.stringify(column)}>
                              {column}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {document.format === "json" && (
                      <div
                        className="segmented"
                        role="group"
                        aria-label="JSON view"
                        data-view={preferences.jsonView}
                      >
                        <button
                          type="button"
                          aria-pressed={preferences.jsonView === "tree"}
                          onClick={() =>
                            setPreferences((current) => ({
                              ...current,
                              jsonView: "tree",
                            }))
                          }
                        >
                          Tree
                        </button>
                        <button
                          type="button"
                          aria-pressed={preferences.jsonView === "raw"}
                          onClick={() =>
                            setPreferences((current) => ({
                              ...current,
                              jsonView: "raw",
                            }))
                          }
                        >
                          Raw
                        </button>
                      </div>
                    )}
                    {document.format === "json" &&
                      preferences.jsonView === "tree" && (
                        <button
                          type="button"
                          className={`quiet ${preferences.showJsonPaths ? "is-on" : ""}`}
                          aria-pressed={preferences.showJsonPaths}
                          onClick={() =>
                            setPreferences((current) => ({
                              ...current,
                              showJsonPaths: !current.showJsonPaths,
                            }))
                          }
                        >
                          Show paths
                        </button>
                      )}
                    {document.format === "json" && (
                      <button
                        type="button"
                        className="quiet"
                        onClick={copyJson}
                      >
                        {copyState === "copied" ? (
                          <Check size={15} />
                        ) : (
                          <Clipboard size={15} />
                        )}{" "}
                        <MorphText>
                          {copyState === "copied"
                            ? "Copied"
                            : copyState === "failed"
                              ? "Copy failed"
                              : "Copy formatted"}
                        </MorphText>
                      </button>
                    )}
                    {document.format === "json" &&
                      preferences.jsonView === "raw" && (
                        <button
                          type="button"
                          className="quiet"
                          onClick={downloadFormatted}
                        >
                          <Download size={15} /> Download formatted
                        </button>
                      )}
                    <button
                      type="button"
                      className="quiet"
                      onClick={downloadOriginal}
                    >
                      <Download size={15} /> Download original
                    </button>
                  </div>
                  <div className="data-pane">
                    {document.format === "json" ? (
                      <div className="json-views">
                        <div
                          className={`json-view ${preferences.jsonView === "tree" ? "is-active" : ""}`}
                          aria-hidden={preferences.jsonView !== "tree"}
                          inert={preferences.jsonView !== "tree"}
                        >
                          <JsonTree
                            value={document.json!}
                            onSelect={(path, value) =>
                              setSelection({ path, value })
                            }
                            selectedPath={selection?.path ?? "$"}
                            search={jsonSearchPending ? "" : workerQuery}
                            showPaths={preferences.showJsonPaths}
                            exactPaths={jsonSearch.exactPaths}
                            branchPaths={jsonSearch.branchPaths}
                          />
                        </div>
                        <div
                          className={`json-view ${preferences.jsonView === "raw" ? "is-active" : ""}`}
                          aria-hidden={preferences.jsonView !== "raw"}
                          inert={preferences.jsonView !== "raw"}
                        >
                          <LargeTextView
                            content={formattedJson}
                            label="Formatted raw JSON"
                          />
                        </div>
                      </div>
                    ) : (
                      <CsvTable
                        columns={document.columns ?? []}
                        search={workerQuery}
                        searchColumn={filterColumn}
                        rows={csvView.rows}
                        total={csvView.total}
                        sort={sort}
                        pageSize={CSV_PAGE_SIZE}
                        onSort={cycleSort}
                        onShowMore={showMoreCsvRows}
                      />
                    )}
                  </div>
                </div>

                <ProfilePanel key={document.format} className="profile-panel">
                  <summary>
                    {document.format === "json" ? "Selected field" : "Columns"}
                    <ChevronDown size={18} aria-hidden="true" />
                  </summary>
                  {document.format === "json" ? (
                    <SelectionDetails
                      key={selection?.path ?? "$"}
                      selection={
                        selection ?? { path: "$", value: document.json! }
                      }
                    />
                  ) : (
                    <div className="selection-details">
                      <p>{csvFindings(csvInsights)}</p>
                      {csvInsights?.columns.map((column) => (
                        <div className="column-profile" key={column.name}>
                          <strong>{column.name}</strong>
                          <span>{columnSummary(column)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </ProfilePanel>
              </div>
            )}
          </section>
        )}

        {!document && !processing && (
          <footer>
            <a href="https://www.clyvora.tech/about/">About Clyvora</a>
            <a href="https://mewvi.xyz/">mewvi</a>
            <a href="https://github.com/Clyvora/Lens/blob/main/PRIVACY.md">
              Privacy
            </a>
            <a href="https://github.com/Clyvora/Lens">Source code</a>
          </footer>
        )}
      </div>
      {dragging && (
        <div className="drop-overlay">
          {document ? "Drop it to open this one instead" : "Drop it here"}
        </div>
      )}

      {conversion && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeConversion();
          }}
        >
          <ConversionDialog
            ref={dialogRef}
            className={`modal export-modal tab-${exportTab}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="conversion-title"
            aria-busy={conversionBusy}
          >
            <div className="modal-head">
              <h2 id="conversion-title">{conversion.name}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={closeConversion}
                aria-label="Close preview"
              >
                <X size={19} />
              </button>
            </div>
            <p className="modal-note">
              This is the new file. Your original stays as it is.
            </p>
            <div
              className="export-tabs"
              role="tablist"
              aria-label="Export view"
            >
              {(["settings", "preview"] as const).map((tab) => (
                <button
                  key={tab}
                  role="tab"
                  id={`export-tab-${tab}`}
                  aria-controls={`export-${tab}`}
                  aria-selected={exportTab === tab}
                  tabIndex={exportTab === tab ? 0 : -1}
                  onKeyDown={(event) => {
                    if (
                      event.key === "ArrowLeft" ||
                      event.key === "ArrowRight"
                    ) {
                      const next = tab === "settings" ? "preview" : "settings";
                      setExportTab(next);
                      globalThis.document
                        .getElementById(`export-tab-${next}`)
                        ?.focus();
                    }
                  }}
                  onClick={() => setExportTab(tab)}
                >
                  {tab === "settings" ? "Settings" : "Preview"}
                </button>
              ))}
            </div>
            {conversionError && (
              <div className="error-banner" role="alert">
                {conversionError} The preview still shows the previous settings.
              </div>
            )}
            <div className="export-body">
              <div
                id="export-settings"
                className="conversion-options"
                aria-label="Conversion options"
              >
                {document?.format === "csv" ? (
                  <>
                    <ChoiceGroup
                      label="Rows"
                      value={preferences.exportScope}
                      disabled={conversionBusy}
                      choices={[
                        {
                          value: "all",
                          label: "All rows",
                          description: String(document.itemCount),
                        },
                        {
                          value: "filtered",
                          label: "Rows you see",
                          description: String(csvView.total),
                        },
                      ]}
                      onChange={(value) =>
                        updateConversionPreference({
                          exportScope: value as "all" | "filtered",
                        })
                      }
                    />
                    <label>
                      <span>Value types</span>
                      <select
                        value={preferences.inferCsvTypes ? "infer" : "text"}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            inferCsvTypes: event.target.value === "infer",
                          })
                        }
                      >
                        <option value="infer">
                          Recognise numbers and true/false
                        </option>
                        <option value="text">Keep every value as text</option>
                      </select>
                    </label>
                    <label>
                      <span>Empty cells</span>
                      <select
                        value={preferences.csvEmptyMode}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            csvEmptyMode: event.target.value as CsvEmptyMode,
                          })
                        }
                      >
                        <option value="empty">Empty text</option>
                        <option value="null">null</option>
                        <option value="omit">Leave the field out</option>
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      <span>List to export</span>
                      <select
                        value={jsonTableSource}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateJsonSource(event.target.value)
                        }
                      >
                        {jsonTableSources.map((source) => (
                          <option key={source.id} value={source.id}>
                            {source.label} ({source.rows} rows)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Separator</span>
                      <select
                        value={preferences.delimiter}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            delimiter: event.target.value as CsvDelimiter,
                          })
                        }
                      >
                        <option value=",">Comma</option>
                        <option value=";">Semicolon</option>
                        <option value={"\t"}>Tab</option>
                      </select>
                    </label>
                    <label>
                      <span>Line endings</span>
                      <select
                        value={preferences.newline}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            newline: event.target.value as CsvLineEnding,
                          })
                        }
                      >
                        <option value={"\n"}>LF (macOS / Linux)</option>
                        <option value={"\r\n"}>CRLF (Windows)</option>
                      </select>
                    </label>
                    <label>
                      <span>Nested values</span>
                      <select
                        value={preferences.nestedMode}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            nestedMode: event.target.value as NestedJsonMode,
                          })
                        }
                      >
                        <option value="stringify">Keep as JSON text</option>
                        <option value="flatten">
                          Give each field a column
                        </option>
                        <option value="expand">
                          Give each list item a row
                        </option>
                      </select>
                    </label>
                    <label>
                      <span>Spreadsheet formulas</span>
                      <select
                        value={preferences.protectFormulas ? "protect" : "keep"}
                        disabled={conversionBusy}
                        onChange={(event) =>
                          updateConversionPreference({
                            protectFormulas: event.target.value === "protect",
                          })
                        }
                      >
                        <option value="protect">
                          Turn them into plain text
                        </option>
                        <option value="keep">Keep unchanged</option>
                      </select>
                    </label>
                  </>
                )}
                <small>Lens remembers these settings in this browser.</small>
              </div>
              <div id="export-preview" className="export-preview">
                {document?.format === "json" && (
                  <p className="option-help">
                    {preferences.nestedMode === "expand"
                      ? "Every list item gets its own row. If a record has two lists, you get every combination, up to a limit."
                      : preferences.nestedMode === "flatten"
                        ? "A nested field becomes a column such as address.city. Lists stay together as JSON text."
                        : "Nested fields and lists stay together as JSON text in one cell."}
                  </p>
                )}
                <div
                  className="conversion-diagnostics"
                  aria-label="Conversion summary"
                >
                  {conversion.diagnostics.map((item) => (
                    <span key={item.label}>
                      <small>{item.label}</small>
                      <strong>{item.value}</strong>
                    </span>
                  ))}
                </div>
                {conversion.truncated && (
                  <p className="preview-limit-note">
                    Only the first part is shown here. The download has
                    everything.
                  </p>
                )}
                <LargeTextView
                  content={conversion.preview}
                  label={`Converted ${conversion.format.toUpperCase()} preview`}
                />
                {conversionBusy && (
                  <div className="conversion-updating" role="status">
                    Updating preview…
                  </div>
                )}
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="quiet" onClick={closeConversion}>
                Close
              </button>
              <button
                type="button"
                className="primary"
                disabled={conversionBusy || Boolean(conversionError)}
                onClick={() => downloadBlob(conversion.blob, conversion.name)}
              >
                <Download size={16} />
                <MorphText>
                  {conversionBusy
                    ? "Updating preview…"
                    : `Download ${conversion.format.toUpperCase()}`}
                </MorphText>
              </button>
            </div>
          </ConversionDialog>
        </div>
      )}

      {pasteOpen && (
        <div className="modal-backdrop">
          <PasteDialog
            ref={dialogRef}
            className="modal paste-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="paste-title"
          >
            <div className="modal-head">
              <h2 id="paste-title">Paste JSON or CSV</h2>
              <button
                type="button"
                className="icon-button"
                onClick={closePaste}
                aria-label="Close paste editor"
              >
                <X size={19} />
              </button>
            </div>
            <p className="modal-note">
              You can still edit it here. It stays in your browser.
            </p>
            <div className="paste-format">
              <label>
                Format
                <select
                  aria-label="Input format"
                  value={pasteFormat}
                  onChange={(event) =>
                    setPasteFormat(event.target.value as "auto" | Format)
                  }
                >
                  <option value="auto">Detect for me</option>
                  <option value="json">JSON</option>
                  <option value="csv">CSV</option>
                </select>
              </label>
            </div>
            {pasteError && (
              <div className="error-banner" role="alert">
                {pasteError}
              </div>
            )}
            {pasteIssue?.line && (
              <pre className="error-context">
                Line {pasteIssue.line}
                {pasteIssue.column ? `, column ${pasteIssue.column}` : ""}
                {": "}
                {pasteValue.split(/\r?\n/)[pasteIssue.line - 1]}
              </pre>
            )}
            <label className="paste-editor-label">
              <span className="sr-only">JSON or CSV data</span>
              <textarea
                className="paste-editor"
                value={pasteValue}
                onChange={(event) => setPasteValue(event.target.value)}
                placeholder={'[{"name": "Ada", "city": "London"}]'}
                spellCheck={false}
                autoFocus
              />
            </label>
            <div className="modal-actions">
              <button type="button" className="quiet" onClick={closePaste}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={!pasteValue.trim() || pasteBusy}
                onClick={() => void inspectPastedData()}
              >
                {pasteBusy ? "Opening…" : "Open data"}
              </button>
            </div>
          </PasteDialog>
        </div>
      )}

      {pendingFile && (
        <div className="modal-backdrop">
          <section
            ref={dialogRef}
            className="modal compact-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="large-file-title"
          >
            <div className="modal-head">
              <h2 id="large-file-title">This is a big file</h2>
            </div>
            <p className="modal-note">
              It is {humanSize(pendingFile.size)}, so opening it can take a
              moment and the page may feel slow.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="quiet"
                autoFocus
                onClick={() => setPendingFile(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  const file = pendingFile;
                  setPendingFile(null);
                  setDocument(null);
                  resetInspectionState();
                  setProcessing("Opening your file…");
                  const readRequestId = ++readRequestRef.current;
                  try {
                    const buffer = await file.arrayBuffer();
                    if (readRequestId !== readRequestRef.current) return;
                    await loadSource(file.name, buffer, file, [buffer]);
                  } catch {
                    if (readRequestId !== readRequestRef.current) return;
                    setProcessing("");
                    setError(
                      "Your browser could not read this file. Check that it still exists, then try again.",
                    );
                  }
                }}
              >
                Open it
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {copyState === "copied"
          ? "JSON copied to clipboard"
          : copyState === "failed"
            ? "Could not copy JSON"
            : ""}
      </div>
    </main>
  );
}

export default App;
