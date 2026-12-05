import { describe, expect, test } from "bun:test";
import { clampLines, esc, fit, rng, textWidth, wrap } from "../src/svg";

describe("esc", () => {
  test("escapes every XML-significant character", () => {
    expect(esc(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
  test("leaves ordinary text and numbers alone", () => {
    expect(esc("P&L")).toBe("P&amp;L");
    expect(esc(6376)).toBe("6376");
  });
});

describe("wrap", () => {
  test("keeps every line within the width", () => {
    const lines = wrap("An esoteric programming language with British-inspired syntax and a REPL", 200, 15);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(textWidth(line, 15)).toBeLessThanOrEqual(200);
  });
  test("keeps an over-long word whole instead of looping", () => {
    expect(wrap("Supercalifragilisticexpialidocious", 50, 15)).toEqual(["Supercalifragilisticexpialidocious"]);
  });
  test("returns nothing for blank text", () => {
    expect(wrap("   ", 100, 12)).toEqual([]);
  });
});

describe("clampLines", () => {
  test("adds an ellipsis only when lines were cut", () => {
    expect(clampLines(["a", "b"], 3)).toEqual(["a", "b"]);
    expect(clampLines(["one,", "two", "three"], 2)).toEqual(["one,", "two…"]);
  });
});

describe("fit", () => {
  test("truncates long text to the width with an ellipsis", () => {
    const out = fit("Loop Speed Benchmark", 80, 12.5);
    expect(out.endsWith("…")).toBe(true);
    expect(textWidth(out, 12.5)).toBeLessThanOrEqual(80);
  });
  test("leaves short text unchanged", () => {
    expect(fit("Go", 80, 12)).toBe("Go");
  });
});

test("rng is deterministic per seed so builds don't churn diffs", () => {
  const a = rng("hero");
  const b = rng("hero");
  const c = rng("galaxy");
  const seqA = [a(), a(), a()];
  expect([b(), b(), b()]).toEqual(seqA);
  expect([c(), c(), c()]).not.toEqual(seqA);
});
