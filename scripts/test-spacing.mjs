import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import postcss from "postcss";

const scale = { helper: 8, sibling: 12, related: 24, group: 36, inset: 40 };
const tokens = new Map(Object.entries(scale).map(([name, size]) => [`--space-${name}`, `${size}px`]));
const values = new Set(["0", "auto", ...Array.from(tokens.keys(), name => `var(${name})`)]);
const spacing = /^(?:(?:scroll-)?(?:padding|margin)|inset)(?:-|$)|^(?:(?:grid-)?(?:row-|column-)?gap|top|right|bottom|left)$/i;

// Only these declarations position against the viewport, sticky header or carousel edge.
const exceptions = new Map([
  ["html | scroll-padding-block-start", "calc(var(--nav-height) + var(--space-related))"],
  [".blog-sidebar | top", "calc(var(--nav-height) + var(--space-group))"],
  [".mobile-panel[popover] | inset-block", "calc(var(--nav-height) + var(--space-helper) + var(--space-helper)) auto"],
  [".mobile-panel[popover] | inset-inline", "var(--site-gutter)"],
  [".project-carousel button | top", "50%"],
  [".project-scroller | margin", "calc(-1 * var(--space-related)) calc(-1 * var(--site-gutter))"],
  [".project-scroller | padding", "var(--space-related) var(--site-gutter)"],
  [".project-scroller | scroll-padding-inline", "var(--site-gutter)"],
]);

function allowed(selector, prop, value) {
  return exceptions.get(`${selector} | ${prop}`) === value || value.split(/\s+/).every(part => values.has(part));
}

assert.ok(allowed(".card", "padding", "0 var(--space-inset)"));
for (const invalid of ["16px", "1.5rem", "var(--untracked)", "calc(var(--space-helper) + 4px)"]) {
  assert.ok(!allowed(".card", "padding", invalid), invalid);
}
assert.ok(!allowed(".card", "top", "50%"));

const files = ["css/style.css", "src/styles/home.css", ...globSync("src/**/*.astro")];
const defined = new Set();
const violations = [];
for (const file of files) {
  const source = readFileSync(file, "utf8");
  const blocks = file.endsWith(".astro")
    ? Array.from(source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi), match => match[1])
    : [source];
  for (const block of blocks) {
    postcss.parse(block, { from: file }).walkDecls(decl => {
      const { prop, value } = decl;
      const selector = decl.parent.selector;
      if (prop.startsWith("--space-")) {
        if (file === "css/style.css" && selector === ":root" && tokens.get(prop) === value) {
          defined.add(prop);
          return;
        }
      } else if (!spacing.test(prop) || allowed(selector, prop, value)) {
        return;
      }
      violations.push(`${file} (${selector})  ${prop}: ${value}`);
    });
  }
}
assert.deepEqual(violations, [], "Off-scale spacing declarations");
assert.deepEqual(defined, new Set(tokens.keys()), "Missing root spacing tokens");
console.log(`Spacing passed for both stylesheets and ${files.length - 2} Astro files.`);
