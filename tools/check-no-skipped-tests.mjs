import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_TEST_DIR = path.join("server", "test");
const TEST_RECEIVER = "(?:test|it|describe|suite|t)";
const FORBIDDEN_MEMBER_CALL_RE = /\.\s*(skip|only|todo)\s*\(/g;
const FORBIDDEN_TEST_PROP_RE = new RegExp(`\\b${TEST_RECEIVER}\\s*\\.\\s*(skip|only|todo)\\b`, "g");
const FORBIDDEN_BRACKET_RE = new RegExp(
  `\\b${TEST_RECEIVER}\\s*\\[\\s*(['"])(skip|only|todo)\\1\\s*\\]`,
  "g",
);
const FORBIDDEN_OPTION_RE = /(?:^|[{,]\s*)(skip|only|todo)\s*:\s*([^,}\n]+)/gm;
const FORBIDDEN_QUOTED_OPTION_RE = /(?:^|[{,]\s*)(['"])(skip|only|todo)\1\s*:\s*([^,}\n]+)/gm;
const TEST_CALL_START_RE = new RegExp(`\\b${TEST_RECEIVER}\\s*\\(`, "g");
const SHORTHAND_OPTION_RE = /(?:^|[{,]\s*)(skip|only|todo)\s*(?=[,}])/gm;
const REGEX_PREV_KEYWORDS = new Set([
  "return",
  "throw",
  "case",
  "in",
  "of",
  "typeof",
  "void",
  "delete",
  "await",
  "yield",
  "new",
  "else",
  "do",
  "instanceof",
]);
const REGEX_PREV_CHARS = new Set("([{:;,?!&|=^~+-*%<>".split(""));

async function collectJsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function isIdentStart(ch) {
  return /[A-Za-z_$]/.test(ch);
}

function isIdentChar(ch) {
  return /[A-Za-z0-9_$]/.test(ch);
}

// Produce two line/column-preserving views:
// - commentFree: comments blanked out, strings and regexes intact
// - codeOnly: comments, strings, templates, and regexes blanked out
function scanSource(source) {
  let commentFree = "";
  let codeOnly = "";
  let i = 0;
  let mode = "code";
  let inRegexClass = false;
  let canStartRegex = true;
  const templateBraceDepths = [];

  const blank = (ch) => (ch === "\n" ? "\n" : " ");
  const emit = (raw, isCode) => {
    commentFree += raw;
    codeOnly += isCode ? raw : blank(raw);
  };
  const emitComment = (raw) => {
    const b = blank(raw);
    commentFree += b;
    codeOnly += b;
  };

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (mode === "code") {
      if (ch === "/" && next === "/") {
        emitComment(ch);
        emitComment(next);
        i += 2;
        mode = "line_comment";
        continue;
      }
      if (ch === "/" && next === "*") {
        emitComment(ch);
        emitComment(next);
        i += 2;
        mode = "block_comment";
        continue;
      }
      if (ch === "/" && canStartRegex) {
        emit(ch, false);
        i += 1;
        mode = "regex";
        inRegexClass = false;
        canStartRegex = false;
        continue;
      }
      if (ch === "'") {
        emit(ch, false);
        i += 1;
        mode = "single_quote";
        canStartRegex = false;
        continue;
      }
      if (ch === '"') {
        emit(ch, false);
        i += 1;
        mode = "double_quote";
        canStartRegex = false;
        continue;
      }
      if (ch === "`") {
        emit(ch, false);
        i += 1;
        mode = "template";
        canStartRegex = false;
        continue;
      }
      if (isIdentStart(ch)) {
        let word = ch;
        let j = i + 1;
        while (j < source.length && isIdentChar(source[j])) {
          word += source[j];
          j += 1;
        }
        emit(word, true);
        i = j;
        canStartRegex = REGEX_PREV_KEYWORDS.has(word);
        continue;
      }
      if (ch === "{" && templateBraceDepths.length > 0) {
        templateBraceDepths[templateBraceDepths.length - 1] += 1;
        emit(ch, true);
        i += 1;
        canStartRegex = true;
        continue;
      }
      if (ch === "}" && templateBraceDepths.length > 0) {
        if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
          templateBraceDepths.pop();
          emit(ch, false);
          i += 1;
          mode = "template";
          canStartRegex = false;
          continue;
        }
        templateBraceDepths[templateBraceDepths.length - 1] -= 1;
        emit(ch, true);
        i += 1;
        canStartRegex = true;
        continue;
      }
      if (!/\s/.test(ch)) {
        canStartRegex = REGEX_PREV_CHARS.has(ch);
      }
      emit(ch, true);
      i += 1;
      continue;
    }

    if (mode === "line_comment") {
      emitComment(ch);
      i += 1;
      if (ch === "\n") mode = "code";
      continue;
    }

    if (mode === "block_comment") {
      if (ch === "*" && next === "/") {
        emitComment(ch);
        emitComment(next);
        i += 2;
        mode = "code";
        continue;
      }
      emitComment(ch);
      i += 1;
      continue;
    }

    if (mode === "regex") {
      if (ch === "\\") {
        emit(ch, false);
        if (next !== undefined) emit(next, false);
        i += 2;
        continue;
      }
      if (ch === "[") {
        inRegexClass = true;
      } else if (ch === "]") {
        inRegexClass = false;
      } else if (ch === "/" && !inRegexClass) {
        emit(ch, false);
        i += 1;
        while (i < source.length && /[a-z]/i.test(source[i])) {
          emit(source[i], false);
          i += 1;
        }
        mode = "code";
        canStartRegex = false;
        continue;
      }
      emit(ch, false);
      i += 1;
      if (ch === "\n") mode = "code";
      continue;
    }

    if (mode === "single_quote" || mode === "double_quote") {
      const quote = mode === "single_quote" ? "'" : '"';
      if (ch === "\\") {
        emit(ch, false);
        if (next !== undefined) emit(next, false);
        i += 2;
        continue;
      }
      emit(ch, false);
      i += 1;
      if (ch === quote) mode = "code";
      continue;
    }

    if (mode === "template") {
      if (ch === "\\") {
        emit(ch, false);
        if (next !== undefined) emit(next, false);
        i += 2;
        continue;
      }
      if (ch === "$" && next === "{") {
        emit(ch, false);
        emit(next, false);
        i += 2;
        templateBraceDepths.push(0);
        mode = "code";
        canStartRegex = true;
        continue;
      }
      emit(ch, false);
      i += 1;
      if (ch === "`") mode = "code";
    }
  }

  return { commentFree, codeOnly };
}

function getLineAndColumn(source, index) {
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < index; i += 1) {
    if (source[i] === "\n") {
      line += 1;
      lastNewline = i;
    }
  }
  return { line, col: index - lastNewline };
}

function findMatchingParen(codeOnly, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < codeOnly.length; i += 1) {
    if (codeOnly[i] === "(") depth += 1;
    else if (codeOnly[i] === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return codeOnly.length;
}

function findTopLevelArgObjectRanges(codeOnly, callOpenIndex, callCloseIndex) {
  const ranges = [];
  let parenDepth = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let objStart = -1;

  for (let i = callOpenIndex + 1; i < callCloseIndex; i += 1) {
    const ch = codeOnly[i];
    if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth -= 1;
    else if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth -= 1;
    else if (ch === "{") {
      if (parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
        objStart = i;
      }
      braceDepth += 1;
    } else if (ch === "}") {
      braceDepth -= 1;
      if (parenDepth === 0 && bracketDepth === 0 && braceDepth === 0 && objStart !== -1) {
        ranges.push([objStart, i + 1]);
        objStart = -1;
      }
    }
  }
  return ranges;
}

function findViolations(filePath, source) {
  const { commentFree, codeOnly } = scanSource(source);
  const violations = [];
  const seen = new Set();

  const add = (index, reason) => {
    const { line, col } = getLineAndColumn(source, index);
    const key = `${line}:${col}:${reason}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ filePath, line, col, reason });
  };

  for (const match of codeOnly.matchAll(FORBIDDEN_MEMBER_CALL_RE)) {
    add(match.index ?? 0, `forbidden test marker ".${match[1]}("`);
  }

  for (const match of codeOnly.matchAll(FORBIDDEN_TEST_PROP_RE)) {
    const afterProp = codeOnly.slice((match.index ?? 0) + match[0].length);
    if (/^\s*\(/.test(afterProp)) continue;
    const propOffset = match[0].lastIndexOf(match[1]);
    add((match.index ?? 0) + propOffset, `forbidden test marker ".${match[1]}"`);
  }

  for (const match of commentFree.matchAll(FORBIDDEN_BRACKET_RE)) {
    if (codeOnly[match.index ?? 0] === " ") continue;
    add(match.index ?? 0, `forbidden bracket test marker ["${match[2]}"]`);
  }

  for (const match of codeOnly.matchAll(FORBIDDEN_OPTION_RE)) {
    const rawValue = match[2].trim();
    if (rawValue === "false") continue;
    const keyOffset = match[0].indexOf(match[1]);
    add(
      (match.index ?? 0) + Math.max(0, keyOffset),
      `forbidden test option "${match[1]}: ${rawValue || "<expression>"}"`,
    );
  }

  for (const match of commentFree.matchAll(FORBIDDEN_QUOTED_OPTION_RE)) {
    const nonSpaceOffset = match[0].search(/\S/);
    const checkIndex = (match.index ?? 0) + Math.max(0, nonSpaceOffset);
    if (codeOnly[checkIndex] === " ") continue;
    const rawValue = match[3].trim();
    if (rawValue === "false") continue;
    const keyOffset = match[0].indexOf(match[2]);
    add(
      (match.index ?? 0) + Math.max(0, keyOffset),
      `forbidden quoted test option "${match[2]}: ${rawValue || "<expression>"}"`,
    );
  }

  // Catch shorthand { skip }, { only }, { todo } inside top-level object args to test()/it()/describe()/suite()/t().
  for (const callMatch of codeOnly.matchAll(TEST_CALL_START_RE)) {
    const openIndex = (callMatch.index ?? 0) + callMatch[0].length - 1;
    const closeIndex = findMatchingParen(codeOnly, openIndex);
    for (const [objStart, objEnd] of findTopLevelArgObjectRanges(codeOnly, openIndex, closeIndex)) {
      const objText = codeOnly.slice(objStart, objEnd);
      for (const shMatch of objText.matchAll(SHORTHAND_OPTION_RE)) {
        const keyOffset = shMatch[0].indexOf(shMatch[1]);
        add(
          objStart + (shMatch.index ?? 0) + Math.max(0, keyOffset),
          `forbidden shorthand test option "{ ${shMatch[1]} }"`,
        );
      }
    }
  }

  return violations.sort((a, b) => a.line - b.line || a.col - b.col);
}

async function main() {
  const args = process.argv.slice(2);
  const files = args.length > 0 ? args : await collectJsFiles(DEFAULT_TEST_DIR);

  const violations = [];
  for (const filePath of files) {
    const source = await readFile(filePath, "utf8");
    violations.push(...findViolations(filePath, source));
  }

  if (violations.length > 0) {
    console.error("test-guard: blocked skipped, focused, or todo test marker(s):");
    for (const v of violations) {
      console.error(`  ${v.filePath}:${v.line}:${v.col} ${v.reason}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`Checked ${files.length} test file(s): no .skip, .only, or .todo markers found.`);
}

main().catch((error) => {
  console.error(`test-guard failed: ${error.message}`);
  process.exitCode = 1;
});
