import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

for (const file of globSync("src/pages/*.astro")) {
  const template = readFileSync(file, "utf8")
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const classes = template.matchAll(/\sclass(?::list)?\s*=\s*("[^"]*"|'[^']*'|\{[^}]*\}|[^\s/>]+)/g);
  const panels = Array.from(classes).filter(([, value]) => /(?:^|[\s'"`])glass-panel(?=$|[\s'"`])/.test(value));
  assert.ok(panels.length <= 2, `${file} has ${panels.length} glass panels plus the site header`);
}

const css = readFileSync("css/style.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const solidSurface = /\.(?:project-card|article-card|articles-grid|site-footer|article-page-layout|article-pagination|surface-panel)(?![\w-])/;
for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (/(?:^|;)\s*(?:-webkit-)?backdrop-filter\s*:/i.test(declarations)) {
    assert.doesNotMatch(selectors, solidSurface, `Unexpected backdrop-filter on ${selectors.trim()}`);
  }
}

const filters = Array.from(css.matchAll(/--glass-filter\s*:\s*([^;}]+)/g), match => match[1].trim());
assert.ok(filters.some(value => value !== "none"), "Missing glass filter");
for (const value of filters.filter(value => value !== "none")) {
  const radius = Number(value.match(/\bblur\(\s*([\d.]+)px\s*\)/)?.[1]);
  assert.ok(radius >= 8 && radius <= 16, `Expected 8–16px glass blur, got ${value}`);
}

console.log("Glass panel counts, backdrop-filter selectors and blur radius passed.");
