import { memo, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

interface JsonTreeProps {
  value: JsonValue;
  search: string;
  showPaths?: boolean;
  exactPaths?: ReadonlySet<string>;
  branchPaths?: ReadonlySet<string>;
  onSelect?: (path: string, value: JsonValue) => void;
  selectedPath?: string;
}

const BRANCH_PAGE_SIZE = 100;
const EMPTY_PATHS = new Set<string>();

function makeChildPath(parent: string, key: string, isArray: boolean) {
  if (isArray) return `${parent}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key)
    ? `${parent}.${key}`
    : `${parent}[${JSON.stringify(key)}]`;
}

function Leaf({
  value,
}: {
  value: Exclude<JsonValue, JsonValue[] | { [key: string]: JsonValue }>;
}) {
  if (value === null) return <span className="json-null">null</span>;
  if (typeof value === "string")
    return <span className="json-string">&quot;{value}&quot;</span>;
  if (typeof value === "number")
    return <span className="json-number">{value}</span>;
  return <span className="json-boolean">{String(value)}</span>;
}

function TreeNode({
  name,
  value,
  depth,
  search,
  path,
  showPaths,
  exactPaths,
  branchPaths,
  onSelect,
  selectedPath,
}: {
  name: string;
  value: JsonValue;
  depth: number;
  search: string;
  path: string;
  showPaths: boolean;
  exactPaths: ReadonlySet<string>;
  branchPaths: ReadonlySet<string>;
  onSelect?: (path: string, value: JsonValue) => void;
  selectedPath?: string;
}) {
  const branch = value !== null && typeof value === "object";
  const isArray = Array.isArray(value);
  const objectKeys = useMemo(
    () => (branch && !isArray ? Object.keys(value) : []),
    [branch, isArray, value],
  );
  const entryCount = isArray ? value.length : objectKeys.length;
  const searchActive = Boolean(search);
  const ownMatch = searchActive && exactPaths.has(path);
  const descendantMatch = searchActive && branchPaths.has(path);
  const [manualOpen, setManualOpen] = useState(
    depth === 0 || (depth === 1 && entryCount <= 50),
  );
  const [visibleCount, setVisibleCount] = useState(BRANCH_PAGE_SIZE);
  const open = searchActive ? ownMatch || descendantMatch : manualOpen;

  useEffect(() => setVisibleCount(BRANCH_PAGE_SIZE), [search]);

  if (!branch) {
    return (
      <div
        role="listitem"
        className={`tree-row ${ownMatch ? "is-match" : ""} ${selectedPath === path ? "is-selected" : ""}`}
        style={{ "--depth": depth } as React.CSSProperties}
      >
        <span className="tree-spacer" />
        <button
          className="json-key"
          onClick={() => onSelect?.(path, value)}
          aria-label={path === "$" ? "Inspect root" : `Inspect ${path}`}
          aria-pressed={selectedPath === path}
        >
          {name}
        </button>
        <span className="json-punctuation">: </span>
        <span className="json-leaf">
          <Leaf value={value} />
        </span>
        {showPaths && <span className="json-path">{path}</span>}
      </div>
    );
  }

  let visibleKeys: string[] = [];
  let matchingCount = 0;
  if (open && isArray && (!searchActive || ownMatch)) {
    matchingCount = entryCount;
    visibleKeys = Array.from(
      { length: Math.min(entryCount, visibleCount) },
      (_, index) => String(index),
    );
  } else if (open) {
    const keys = isArray
      ? Array.from({ length: entryCount }, (_, index) => String(index))
      : objectKeys;
    const matchingKeys =
      searchActive && !ownMatch
        ? keys.filter((key) => {
            const nextPath = makeChildPath(path, key, isArray);
            return exactPaths.has(nextPath) || branchPaths.has(nextPath);
          })
        : keys;
    matchingCount = matchingKeys.length;
    visibleKeys = matchingKeys.slice(0, visibleCount);
  }
  return (
    <div
      role="listitem"
      className={`tree-branch ${descendantMatch && search ? "has-match" : ""}`}
    >
      <div
        className={`tree-row ${ownMatch ? "is-match" : ""} ${selectedPath === path ? "is-selected" : ""}`}
        style={{ "--depth": depth } as React.CSSProperties}
      >
        <button
          type="button"
          className="tree-toggle"
          aria-expanded={open}
          aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
          onClick={() => setManualOpen(!open)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button
          className="json-key"
          onClick={() => onSelect?.(path, value)}
          aria-label={path === "$" ? "Inspect root" : `Inspect ${path}`}
          aria-pressed={selectedPath === path}
        >
          {name}
        </button>
        <span className="json-punctuation">: {isArray ? "[" : "{"}</span>
        <span className="tree-summary">
          {entryCount.toLocaleString()}{" "}
          {isArray
            ? entryCount === 1
              ? "item"
              : "items"
            : entryCount === 1
              ? "field"
              : "fields"}
        </span>
        {showPaths && <span className="json-path">{path}</span>}
      </div>
      {open && (
        <div className="tree-children" role="list" aria-label={name}>
          {visibleKeys.map((key) => {
            const child = isArray
              ? (value as JsonValue[])[Number(key)]
              : (value as Record<string, JsonValue>)[key];
            const childPath = makeChildPath(path, key, isArray);
            return (
              <TreeNode
                key={key}
                name={key}
                value={child}
                depth={depth + 1}
                search={search}
                path={childPath}
                showPaths={showPaths}
                exactPaths={exactPaths}
                branchPaths={branchPaths}
                onSelect={onSelect}
                selectedPath={selectedPath}
              />
            );
          })}
          {visibleCount < matchingCount && (
            <div
              role="listitem"
              className="tree-row tree-more-row"
              style={{ "--depth": depth + 1 } as React.CSSProperties}
            >
              <button
                type="button"
                className="tree-more"
                onClick={() =>
                  setVisibleCount((count) => count + BRANCH_PAGE_SIZE)
                }
              >
                Show {Math.min(BRANCH_PAGE_SIZE, matchingCount - visibleCount)}{" "}
                more
                <span>{matchingCount - visibleCount} remaining</span>
              </button>
            </div>
          )}
          <div
            className="tree-row tree-close"
            aria-hidden="true"
            style={{ "--depth": depth } as React.CSSProperties}
          >
            {isArray ? "]" : "}"}
          </div>
        </div>
      )}
    </div>
  );
}

export const JsonTree = memo(function JsonTree({
  value,
  search,
  showPaths = false,
  exactPaths = EMPTY_PATHS,
  branchPaths = EMPTY_PATHS,
  onSelect,
  selectedPath,
}: JsonTreeProps) {
  return (
    <div className="json-tree" role="list" aria-label="JSON structure">
      <TreeNode
        name="root"
        value={value}
        depth={0}
        search={search.trim()}
        path="$"
        showPaths={showPaths}
        exactPaths={exactPaths}
        branchPaths={branchPaths}
        onSelect={onSelect}
        selectedPath={selectedPath}
      />
    </div>
  );
});
