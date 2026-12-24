import type {
  CsvColumnInsight,
  CsvDelimiter,
  CsvEmptyMode,
  CsvLineEnding,
  JsonInsights,
  JsonValue,
  NestedJsonMode,
  ParseIssue,
} from "../lib";

export interface SortSpec {
  column: string;
  direction: "asc" | "desc";
}

export interface ParsedDocumentPayload {
  format: "json" | "csv";
  /**
   * "source": the JSON is valid, but has numbers that may have been rounded.
   * The payload then only carries the original text, never parsed values.
   */
  mode: "inspect" | "source";
  sourceText?: string;
  json?: JsonValue;
  formattedJson?: string;
  columns?: string[];
  itemCount: number;
  issues: ParseIssue[];
  csvInsights?: {
    columns: CsvColumnInsight[];
    totalEmptyCells: number;
    duplicateRows: number;
  };
  jsonInsights?: JsonInsights;
  jsonTableSources?: Array<{ id: string; label: string; rows: number }>;
}

export interface CsvQueryPayload {
  rows: Array<Record<string, string>>;
  total: number;
}

export interface JsonSearchPayload {
  exactPaths: string[];
  branchPaths: string[];
  matches: number;
}

export interface ConversionPayload {
  preview: string;
  blob: Blob;
  truncated: boolean;
  format: "json" | "csv";
  diagnostics: Array<{ label: string; value: string }>;
}

export type WorkerRequest =
  | {
      id: number;
      type: "parse";
      filename: string;
      content: string | ArrayBuffer;
      format?: "auto" | "json" | "csv";
    }
  | {
      id: number;
      type: "queryCsv";
      query: string;
      column: string | null;
      sort: SortSpec | null;
      limit: number;
    }
  | { id: number; type: "searchJson"; query: string }
  | {
      id: number;
      type: "convert";
      sourceFormat: "json" | "csv";
      exportScope: "all" | "filtered";
      query: string;
      column: string | null;
      sort: SortSpec | null;
      delimiter: CsvDelimiter;
      newline: CsvLineEnding;
      nestedMode: NestedJsonMode;
      protectFormulas: boolean;
      jsonTableSource: string;
      inferCsvTypes: boolean;
      csvEmptyMode: CsvEmptyMode;
    }
  | { id: number; type: "clear" };

export interface WorkerResponse<T = unknown> {
  id: number;
  ok: boolean;
  data?: T;
  error?: string;
  issue?: ParseIssue;
}
