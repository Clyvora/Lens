import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { ClipboardPaste, FolderOpen, X } from "lucide-react";

interface StartScreenProps {
  error: string;
  onDismissError: () => void;
  onOpen: () => void;
  onPaste: () => void;
  onExample: (format: "json" | "csv") => void;
}

const PEOPLE = [
  ["Ada", "London", "yes"],
  ["Grace", "New York", "yes"],
  ["Linus", "Helsinki", "no"],
  ["Margaret", "Chicago", "yes"],
  ["Edsger", "Rotterdam", "no"],
  ["Barbara", "Los Angeles", "yes"],
  ["Alan", "London", "no"],
  ["Radia", "Seattle", "yes"],
  ["Dennis", "Bronxville", "no"],
];

const TREE = [
  { depth: 0, text: "people", note: "4 items" },
  { depth: 1, text: "0", note: "4 fields" },
  { depth: 2, text: "name", value: '"Ada"' },
  { depth: 2, text: "city", value: '"London"' },
  { depth: 2, text: "skills", note: "2 items" },
  { depth: 3, text: "0", value: '"Research"' },
];

// Rows are listed in sorted order; `from` is where each one sits in the file.
const HOURS = [
  { name: "Lumen", status: "Review", hours: 8, from: 3 },
  { name: "Beacon", status: "Paused", hours: 17, from: 1 },
  { name: "Atlas", status: "Active", hours: 42, from: 0 },
  { name: "Morrow", status: "Active", hours: 63, from: 2 },
];

const style = (values: Record<string, string | number>) =>
  values as CSSProperties;

function Headline({ children }: { children: string }) {
  return children.split(" ").map((word, index) => (
    <span key={index}>
      {index > 0 && " "}
      <span className="word">
        <span style={{ animationDelay: `${index * 80}ms` }}>{word}</span>
      </span>
    </span>
  ));
}

/** Raw JSON, with a lens that shows the same rows as a table. */
function LensDemo() {
  const demo = useRef<HTMLDivElement>(null);
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.classList.add("is-held");
    event.currentTarget.style.setProperty(
      "--lens-x",
      `${event.clientX - bounds.left}px`,
    );
    event.currentTarget.style.setProperty(
      "--lens-y",
      `${event.clientY - bounds.top}px`,
    );
  };
  const release = () => {
    demo.current?.style.removeProperty("--lens-x");
    demo.current?.style.removeProperty("--lens-y");
  };
  return (
    <div
      ref={demo}
      className="lens-demo"
      aria-hidden="true"
      onPointerMove={follow}
      onPointerLeave={release}
      onPointerCancel={release}
    >
      <div className="demo-raw">
        {PEOPLE.map(([name, city, active]) => (
          <span key={name}>
            {`{"name":"${name}","city":"${city}","active":${active === "yes"}},`}
          </span>
        ))}
      </div>
      <div className="demo-clear">
        {PEOPLE.map(([name, city, active]) => (
          <span key={name}>
            <b>{name}</b>
            <span>{city}</span>
            <span className={active === "yes" ? "demo-yes" : ""}>{active}</span>
          </span>
        ))}
      </div>
      <i className="demo-ring" />
    </div>
  );
}

/** Plays its scene once when it scrolls into view, and again on hover. */
function Example({
  title,
  text,
  action,
  onOpen,
  children,
}: {
  title: string;
  text: string;
  action: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  const card = useRef<HTMLElement>(null);
  const lastRun = useRef(-Infinity);
  const [run, setRun] = useState(0);
  const play = () => {
    if (performance.now() - lastRun.current < 2600) return;
    lastRun.current = performance.now();
    setRun((value) => value + 1);
  };
  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) play();
      },
      { threshold: 0.4 },
    );
    observer.observe(card.current);
    return () => observer.disconnect();
  }, []);
  return (
    <article
      ref={card}
      className="example"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") play();
      }}
    >
      <div
        key={run}
        className={`example-scene ${run ? "is-playing" : ""}`}
        aria-hidden="true"
      >
        {children}
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="quiet" onClick={onOpen}>
        {action}
      </button>
    </article>
  );
}

export function StartScreen({
  error,
  onDismissError,
  onOpen,
  onPaste,
  onExample,
}: StartScreenProps) {
  return (
    <div id="top" className="start">
      <section className="start-panel" aria-labelledby="page-title">
        <div className="start-copy">
          <h1 id="page-title">
            <Headline>Read your data without squinting.</Headline>
          </h1>
          <p>
            Open a JSON or CSV file, or drop it anywhere on this page. You can
            search it, sort it, and save it in the other format.
          </p>
          <div className="start-actions">
            <button
              type="button"
              className="start-open"
              aria-keyshortcuts="Control+O Meta+O"
              onClick={onOpen}
            >
              <FolderOpen size={19} aria-hidden="true" /> Open a file
            </button>
            <button type="button" className="start-paste" onClick={onPaste}>
              <ClipboardPaste size={18} aria-hidden="true" /> Paste data
            </button>
          </div>
          {error && (
            <div className="start-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        <LensDemo />
      </section>

      <div className="examples">
        <Example
          title="JSON opens as a tree"
          text="Open only the parts you need. Click a field to see what it is and copy its path."
          action="Try people.json"
          onOpen={() => onExample("json")}
        >
          <div className="scene-tree">
            {TREE.map((line, index) => (
              <span
                key={index}
                style={style({
                  "--depth": line.depth,
                  "--delay": `${200 + index * 170}ms`,
                })}
              >
                <b>{line.text}</b>
                {line.value ? (
                  <em>{line.value}</em>
                ) : (
                  <small>{line.note}</small>
                )}
              </span>
            ))}
          </div>
        </Example>
        <Example
          title="CSV opens as a table"
          text="Click a heading to sort by it. Search every column, or only the one you pick."
          action="Try projects.csv"
          onOpen={() => onExample("csv")}
        >
          <div className="scene-table">
            <span className="scene-head">
              <b>name</b>
              <b>status</b>
              <b className="scene-sorted">hours</b>
            </span>
            {HOURS.map((row, index) => (
              <span
                key={row.name}
                style={style({
                  "--from": row.from - index,
                  "--delay": `${700 + index * 70}ms`,
                })}
              >
                <b>{row.name}</b>
                <span>{row.status}</span>
                <span>{row.hours}</span>
              </span>
            ))}
          </div>
        </Example>
      </div>

      <section className="start-notes" aria-labelledby="notes-title">
        <h2 id="notes-title">Before you open something</h2>
        <dl>
          <div>
            <dt>Where does my file go?</dt>
            <dd>
              Nowhere. Your browser reads it, and it is gone from Lens when you
              close the tab. We do count page views, but never see your data.
            </dd>
          </div>
          <div>
            <dt>How big can it be?</dt>
            <dd>
              Up to 25 MB on most computers. On phones, and computers with
              little memory, the limit is 10 MB.
            </dd>
          </div>
          <div>
            <dt>Can I rely on the export?</dt>
            <dd>
              Lens is still in beta. It never changes your original file, but
              look over the converted copy before you use it for something that
              matters.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
