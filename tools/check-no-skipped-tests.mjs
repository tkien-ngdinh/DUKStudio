import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_TEST_DIR = path.join("server", "test");
const FORBIDDEN_MEMBER_RE = /\.\s*(skip|only|todo)\s*\(/g;
const FORBIDDEN_OPTION_RE = /(?:^|[{,]\s*)(skip|only|todo)\s*:\s*([^,}\n]+)/gm;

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

// Blank out comments and string/template text while preserving line and column positions.
function stripCommentsAndStrings(source) {
  let out = "";
  let i = 0;
  let mode = "code";
  const templateBraceDepths = [];

  const blankChar = (ch) => (ch === "\n" ? "\n" : " ");

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (mode === "code") {
      if (ch === "/" && next === "/") {
        out += "  ";
        i += 2;
        mode = "line_comment";
        continue;
      }
      if (ch === "/" && next === "*") {
        out += "  ";
        i += 2;
        mode = "block_comment";
        continue;
      }
      if (ch === "'") {
        out += " ";
        i += 1;
        mode = "single_quote";
        continue;
      }
      if (ch === '"') {
        out += " ";
        i += 1;
        mode = "double_quote";
        continue;
      }
      if (ch === "`") {
        out += " ";
        i += 1;
        mode = "template";
        continue;
      }
      if (ch === "{" && templateBraceDepths.length > 0) {
        templateBraceDepths[templateBraceDepths.length - 1] += 1;
        out += ch;
        i += 1;
        continue;
      }
      if (ch === "}" && templateBraceDepths.length > 0) {
        if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
          templateBraceDepths.pop();
          out += " ";
          i += 1;
          mode = "template";
          continue;
        }
        templateBraceDepths[templateBraceDepths.length - 1] -= 1;
        out += ch;
        i += 1;
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }

    if (mode === "line_comment") {
      out += blankChar(ch);
      i += 1;
      if (ch === "\n") mode = "code";
      continue;
    }

    if (mode === "block_comment") {
      if (ch === "*" && next === "/") {
        out += "  ";
        i += 2;
        mode = "code";
        continue;
      }
      out += blankChar(ch);
      i += 1;
      continue;
    }

    if (mode === "single_quote" || mode === "double_quote") {
      const quote = mode === "single_quote" ? "'" : '"';
      if (ch === "\\") {
        out += blankChar(ch) + (next !== undefined ? blankChar(next) : "");
        i += 2;
        continue;
      }
      out += blankChar(ch);
      i += 1;
      if (ch === quote) mode = "code";
      continue;
    }

    if (mode === "template") {
      if (ch === "\\") {
        out += blankChar(ch) + (next !== undefined ? blankChar(next) : "");
        i += 2;
        continue;
      }
      if (ch === "$" && next === "{") {
        out += "  ";
        i += 2;
        templateBraceDepths.push(0);
        mode = "code";
        continue;
      }
      out += blankChar(ch);
      i += 1;
      if (ch === "`") mode = "code";
    }
  }

  return out;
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

function findViolations(filePath, source) {
  const code = stripCommentsAndStrings(source);
  const violations = [];

  for (const match of code.matchAll(FORBIDDEN_MEMBER_RE)) {
    const marker = match[1];
    const { line, col } = getLineAndColumn(source, match.index ?? 0);
    violations.push({
      filePath,
      line,
      col,
      reason: `forbidden test marker ".${marker}("`,
    });
  }

  for (const match of code.matchAll(FORBIDDEN_OPTION_RE)) {
    const marker = match[1];
    const rawValue = match[2].trim();
    if (rawValue === "false") continue;
    const keyOffset = match[0].indexOf(marker);
    const { line, col } = getLineAndColumn(source, (match.index ?? 0) + Math.max(0, keyOffset));
    violations.push({
      filePath,
      line,
      col,
      reason: `forbidden test option "${marker}: ${rawValue || "<expression>"}"`,
    });
  }

  return violations;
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
