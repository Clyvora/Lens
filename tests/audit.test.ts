import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyzeCsv,
  csvToJson,
  detectFormat,
  jsonToCsv,
  parseCsv,
} from "../src/lib/data";

describe("audit conversion regressions", () => {
  it("preserves prototype-like CSV headers and JSON keys", () => {
    const parsed = parseCsv("__proto__,toString,constructor\nkept,actual,yes");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(JSON.stringify(csvToJson(parsed.data))).toBe(
      '[{"__proto__":"kept","toString":"actual","constructor":"yes"}]',
    );
    expect(analyzeCsv(parsed.data).totalEmptyCells).toBe(0);
    for (const nestedMode of ["stringify", "flatten", "expand"] as const) {
      expect(
        jsonToCsv(
          JSON.parse(
            '[{"__proto__":"kept","toString":"actual","x":1},{"x":2}]',
          ),
          { nestedMode },
        ),
      ).toEqual({ ok: true, data: "__proto__,toString,x\nkept,actual,1\n,,2" });
    }
  });
  it("protects headers and values without changing lookup keys", () => {
    expect(
      jsonToCsv([{ "=1+1": "@value" }], { protectFormulas: true }),
    ).toEqual({ ok: true, data: "'=1+1\n'@value" });
  });
  it("detects a 200000 row CSV within the size limit", () => {
    expect(
      detectFormat("large.csv", "a,b\n" + "1,2\n".repeat(200000)).format,
    ).toBe("csv");
  });
});

describe("audit worker regressions", () => {
  let handler: (event: { data: unknown }) => void;
  let response: { data: any };
  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal("self", {
      addEventListener: (_: string, callback: typeof handler) => {
        handler = callback;
      },
      postMessage: (value: typeof response) => {
        response = value;
      },
    });
    await import("../src/workers/data.worker");
  });
  it("filters a column named all independently", () => {
    handler({
      data: {
        id: 1,
        type: "parse",
        filename: "data.csv",
        content: "all,other\nno,needle",
      },
    });
    handler({
      data: {
        id: 2,
        type: "queryCsv",
        query: "needle",
        column: "all",
        sort: null,
        limit: 100,
      },
    });
    expect(response.data.total).toBe(0);
    handler({
      data: {
        id: 3,
        type: "queryCsv",
        query: "needle",
        column: null,
        sort: null,
        limit: 100,
      },
    });
    expect(response.data.total).toBe(1);
  });
  it("honors explicit input format over automatic detection", () => {
    handler({
      data: {
        id: 1,
        type: "parse",
        filename: "data.csv",
        content: '{"active":true}',
        format: "json",
      },
    });
    expect(response.data.format).toBe("json");
    expect(response.data.json).toEqual({ active: true });
    handler({
      data: {
        id: 2,
        type: "parse",
        filename: "data.csv",
        content: "name,active\nAda,true",
        format: "json",
      },
    });
    expect(response).toMatchObject({
      ok: false,
      issue: { code: "INVALID_JSON" },
    });
  });
  it("returns a structured location for errors in pasted JSON", () => {
    handler({
      data: {
        id: 1,
        type: "parse",
        filename: "pasted-data",
        content: '{\n  "name": "Lens",\n  broken\n}',
        format: "json",
      },
    });
    expect(response).toMatchObject({
      ok: false,
      issue: {
        code: "INVALID_JSON",
        line: expect.any(Number),
        column: expect.any(Number),
      },
    });
  });
  it("keeps dotted and nested table sources separate", () => {
    handler({
      data: {
        id: 1,
        type: "parse",
        filename: "data.json",
        content: '[{"a.b":[{"v":"literal"}],"a":{"b":[{"v":"nested"}]}}]',
      },
    });
    expect(response.data.jsonTableSources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: '$[]["a.b"]', rows: 1 }),
        expect.objectContaining({ id: "$[].a.b", rows: 1 }),
      ]),
    );
  });

  const send = (request: Record<string, unknown>) => {
    handler({ data: { id: 1, ...request } });
    return response as { data: any; ok?: boolean; error?: string };
  };
  const parse = (content: string | ArrayBuffer, filename = "data.json") =>
    send({ type: "parse", filename, content });
  const convert = (sourceFormat: "json" | "csv") =>
    send({
      type: "convert",
      sourceFormat,
      exportScope: "all",
      query: "",
      column: null,
      sort: null,
      delimiter: ",",
      newline: "\n",
      nestedMode: "stringify",
      protectFormulas: true,
      jsonTableSource: "$",
      inferCsvTypes: true,
      csvEmptyMode: "empty",
    });

  it.each(["9007199254740993", "-9007199254740993", "1e400"])(
    "only returns the original text for JSON with %s",
    (number) => {
      const content = `[\r\n    {"id": ${number}}\r\n]\r\n`;
      const bytes = new TextEncoder().encode(content);
      expect(parse(bytes.buffer).data).toEqual({
        format: "json",
        mode: "source",
        sourceText: content,
        itemCount: 1,
        issues: [],
      });
      expect(convert("json").ok).toBe(false);
      expect(send({ type: "searchJson", query: "9" }).ok).toBe(false);
    },
  );

  it("keeps the normal workflow for safe numbers and quoted IDs", () => {
    const { data } = parse(
      '[{"id":"9007199254740993","max":9007199254740991,"n":42,"d":0.25}]',
    );
    expect(data).toMatchObject({ format: "json", mode: "inspect" });
    expect(data.sourceText).toBeUndefined();
    expect(convert("json").data.preview).toBe(
      "id,max,n,d\n9007199254740993,9007199254740991,42,0.25",
    );
  });

  it("never converts an earlier document after a risky, broken or empty one", () => {
    for (const next of ['[{"id":9007199254740993}]', '[{"id":1},,]', "  "]) {
      expect(parse('[{"name":"Ada"}]').data.mode).toBe("inspect");
      expect(convert("json").ok).toBe(true);
      parse(next);
      expect(convert("json").ok).toBe(false);

      expect(parse("name\nAda,1", "data.csv").data.format).toBe("csv");
      parse(next);
      expect(convert("csv").ok).toBe(false);
    }
  });

  it("recovers when switching from risky JSON to JSON and then CSV", () => {
    expect(parse('[{"id":9007199254740993}]').data.mode).toBe("source");
    expect(parse('[{"id":7}]').data.mode).toBe("inspect");
    expect(convert("json").data.preview).toBe("id\n7");
    expect(parse("id,name\n8,Ada", "data.csv").data.mode).toBe("inspect");
    expect(convert("csv").data.preview).toContain('"id": 8');
    expect(convert("json").ok).toBe(false);
  });
});
