import { memo } from "react";
import { ArrowUp } from "lucide-react";

interface SortSpec {
  column: string;
  direction: "asc" | "desc";
}

interface CsvTableProps {
  columns: string[];
  rows: Array<Record<string, string>>;
  total: number;
  sort: SortSpec | null;
  pageSize: number;
  search: string;
  searchColumn: string | null;
  onSort: (column: string) => void;
  onShowMore: () => void;
}

/** Marks the first place a cell matches the search. */
function Highlight({ text, search }: { text: string; search: string }) {
  const start = search ? text.toLowerCase().indexOf(search.toLowerCase()) : -1;
  if (start < 0) return text;
  const end = start + search.length;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export const CsvTable = memo(function CsvTable({
  columns,
  rows,
  total,
  sort,
  pageSize,
  search,
  searchColumn,
  onSort,
  onShowMore,
}: CsvTableProps) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                aria-sort={
                  sort?.column === column
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
              >
                <button type="button" onClick={() => onSort(column)}>
                  {column}
                  {sort?.column === column && (
                    <ArrowUp size={15} aria-hidden="true" />
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {total ? (
            <>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {columns.map((column) => (
                    <td key={column}>
                      {row[column] === "" || row[column] == null ? (
                        <span className="empty-cell">empty</span>
                      ) : searchColumn === null || searchColumn === column ? (
                        <Highlight text={row[column]} search={search.trim()} />
                      ) : (
                        row[column]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length < total && (
                <tr className="table-more-row">
                  <td colSpan={columns.length || 1}>
                    <button
                      type="button"
                      className="table-more"
                      onClick={onShowMore}
                    >
                      Show next {Math.min(pageSize, total - rows.length)} rows
                      <span>{total - rows.length} remaining</span>
                    </button>
                  </td>
                </tr>
              )}
            </>
          ) : (
            <tr>
              <td className="no-results" colSpan={columns.length || 1}>
                Nothing found. Try another word or search all columns.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
});
