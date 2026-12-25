/**
 * Discipline of the simulation sources (A10), as static checks on src/core, src/data and src/scenarios: integer
 * fixed-point state, no platform-dependent or wall-clock inputs, no hash-map iteration — a raw `/` can leave a fraction
 * in the state, Math.* can round differently across engines, and Date/performance would bind a run to the machine, not the seed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SIM_DIRS = ['src/core', 'src/data', 'src/scenarios'];

/** The one place an exact division is spelled out. */
const ALLOW_RAW_DIVISION = new Set(['src/core/int.ts']);

/** The driver keeps an order schedule keyed by tick. It is looked up, never iterated, and is not world state. */
const ALLOW_HASH_CONTAINERS = new Set(['src/core/driver.ts']);

/** Math members that are exact on integers. Anything else (random, round, pow, sqrt, ...) is banned. */
const MATH_OK = new Set(['min', 'max', 'abs', 'imul', 'floor', 'ceil', 'trunc', 'sign']);

/** Every .ts file under a directory, recursively. */
function tsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) tsFiles(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** Remove comments and string/template contents, keeping line breaks so positions survive. */
export function stripCommentsAndStrings(src: string): string {
  let out = '';
  let mode: 'code' | 'line' | 'block' | 'single' | 'double' | 'template' = 'code';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '\n' || c === '\r') {
      if (mode === 'line') mode = 'code';
      out += c;
      continue;
    }
    if (mode === 'line') continue;
    if (mode === 'block') {
      if (c === '*' && d === '/') {
        mode = 'code';
        i++;
      }
      continue;
    }
    if (mode === 'single' || mode === 'double') {
      const q = mode === 'single' ? "'" : '"';
      if (c === '\\') i++;
      else if (c === q) mode = 'code';
      continue;
    }
    if (mode === 'template') {
      if (c === '\\') i++;
      else if (c === '`') mode = 'code';
      continue;
    }
    if (c === '/' && d === '/') {
      mode = 'line';
      i++;
      continue;
    }
    if (c === '/' && d === '*') {
      mode = 'block';
      i++;
      continue;
    }
    if (c === "'") {
      mode = 'single';
      continue;
    }
    if (c === '"') {
      mode = 'double';
      continue;
    }
    if (c === '`') {
      mode = 'template';
      continue;
    }
    out += c;
  }
  return out;
}

interface Violation {
  file: string;
  line: number;
  text: string;
  why: string;
}

/** The 1-based line number of a character index. */
function lineOf(code: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index; i++) if (code[i] === '\n') n++;
  return n;
}

/** A `/` that is not division would open a regex literal; the simulation sources use none — this classifies which `/` is which. */
function looksLikeRegex(code: string, index: number): boolean {
  let j = index - 1;
  while (j >= 0 && /\s/.test(code[j])) j--;
  return j < 0 || '(:,=![&|?{};'.includes(code[j]) || /\b(return|typeof|case|in|of|do|else)\b$/.test(code.slice(0, j + 1));
}

/** Scan one simulation source for the banned shapes; returns every violation found. */
export function scan(file: string, src: string): Violation[] {
  const code = stripCommentsAndStrings(src);
  const out: Violation[] = [];
  const flag = (index: number, why: string): void => {
    const text = code.slice(code.lastIndexOf('\n', index) + 1, code.indexOf('\n', index) < 0 ? undefined : code.indexOf('\n', index)).trim();
    out.push({ file, line: lineOf(code, index), text, why });
  };
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '/' && code[i + 1] !== '=') {
      if (looksLikeRegex(code, i)) flag(i, 'regular-expression literal in the simulation');
      else if (!ALLOW_RAW_DIVISION.has(file)) flag(i, "raw '/' (use idiv / fxDiv from core/int.ts)");
    }
    if (c === '*' && code[i + 1] === '*') flag(i, "'**' can produce non-integers (pre-compute the constant)");
  }
  const banned: [RegExp, string][] = [
    [/\bMath\.([A-Za-z]+)/g, 'Math member that is not exact on integers'],
    [/\bDate\b/g, 'wall-clock time'],
    [/\bperformance\b/g, 'wall-clock time'],
    [/\bcrypto\b/g, 'non-seeded randomness'],
    [/\bMath\.random\b/g, 'non-seeded randomness'],
    [/\bObject\.(keys|values|entries|assign|fromEntries|freeze)\b/g, 'hash-map iteration / object enumeration'],
    [/\.\s*(values|entries|keys)\s*\(\s*\)/g, 'iterating a hash container'],
    [/\bfor\s*\([^)]*\s(in)\s[^)]*\)/g, 'for...in enumerates object keys'],
    [/\bstructuredClone\b/g, 'copies by enumeration'],
    [/\b(?:Map|Set|WeakMap|WeakSet)\b/g, 'hash container (arrays only: SoA, A10)'],
    [/\bconsole\./g, 'output inside the reducer'],
    [/\b(?:parseFloat|parseInt)\b/g, 'string parsing inside the sim'],
    [/\b(?:globalThis|window|document|process\.env)\b/g, 'ambient state'],
    [/\.sort\s*\(\s*\)/g, 'sort() without a comparator sorts as strings'],
  ];
  for (const [re, why] of banned) {
    re.lastIndex = 0;
    for (let m = re.exec(code); m; m = re.exec(code)) {
      if (why.startsWith('Math member') && MATH_OK.has(m[1])) continue;
      if (why.startsWith('hash container') && ALLOW_HASH_CONTAINERS.has(file)) continue;
      flag(m.index, `${why}: ${m[0]}`);
    }
  }
  return out;
}

/** Fractional numeric literals: integer state only (A10); the researched table may quote fractions, norms.ts integerises them. */
function fractionalLiterals(file: string, src: string): Violation[] {
  const code = stripCommentsAndStrings(src);
  const out: Violation[] = [];
  const re = /(?<![\w.])(\d+\.\d+)(?![\w.])/g;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    out.push({ file, line: lineOf(code, m.index), text: m[0], why: 'fractional literal in the simulation' });
  }
  return out;
}

describe('simulation sources keep A10 discipline', () => {
  const files = SIM_DIRS.flatMap((d) => tsFiles(join(ROOT, d)));
  const integerOnlyDirs = ['src/core', 'src/data/norms.ts', 'src/scenarios'];

  it('covers the whole simulation tree', () => {
    assert.ok(files.length >= 12, `${files.length} files`);
    assert.ok(files.some((f) => f.endsWith(join('src', 'core', 'step.ts'))));
    assert.ok(files.some((f) => f.endsWith(join('src', 'data', 'normsTable.ts'))));
  });

  it('has no raw division, transcendental, wall-clock or hash-map enumeration', () => {
    const bad = files.flatMap((f) => scan(relative(ROOT, f), readFileSync(f, 'utf8')));
    assert.deepEqual(
      bad.map((v) => `${v.file}:${v.line} ${v.why} -> ${v.text}`),
      [],
      'simulation sources break the integer / deterministic discipline',
    );
  });

  it('spells constants as integers outside the researched table', () => {
    const targets = files.filter((f) => integerOnlyDirs.some((d) => relative(ROOT, f).startsWith(d)));
    const bad = targets.flatMap((f) => fractionalLiterals(relative(ROOT, f), readFileSync(f, 'utf8')));
    assert.deepEqual(
      bad.map((v) => `${v.file}:${v.line} ${v.why} -> ${v.text}`),
      [],
    );
  });

  it('the scanner itself sees through comments and strings', () => {
    const sample = [
      "// a comment with Math.random and 3 / 2 and 'quotes'",
      'const url = "https://example.test/a/b"; // / in a string',
      'const x = idiv(a * 1000, b); /* Math.sqrt(2) */',
      'const y = a / b;',
      'const z = 2.5;',
    ].join('\n');
    const rel = 'src/core/sample.ts';
    assert.deepEqual(
      scan(rel, sample).map((v) => v.line),
      [4],
    );
    assert.deepEqual(
      fractionalLiterals(rel, sample).map((v) => v.line),
      [5],
    );
  });
});
