import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { DomUtils, parseDocument } from "htmlparser2";
import { icon } from "../src/lib/icons.js";

const main = readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
const snapshot = readFileSync(new URL("../js/projects-data.js", import.meta.url), "utf8");
const projectsPage = readFileSync(new URL("../src/pages/projects.astro", import.meta.url), "utf8");
assert.match(projectsPage, /data-star-icon=\{icon\("star"\)\}/);

function loadProjects(response, { offline = false, withSnapshot = true } = {}) {
  const grid = {
    innerHTML: "",
    dataset: { starIcon: icon("star") },
    addEventListener(type, listener, capture) {
      assert.equal(type, "error");
      assert.equal(capture, true, "A delegated image error handler must capture non-bubbling errors");
      this.onImageError = listener;
    },
  };
  const status = { textContent: "" };
  const context = vm.createContext({
    window: {},
    localStorage: { getItem: () => null },
    document: {
      documentElement: { setAttribute() {} },
      querySelectorAll: () => [],
      querySelector: () => null,
      getElementById: (id) => ({ "projects-grid": grid, "projects-status": status })[id] || null,
    },
    fetch: (url) => {
      assert.match(url, /type=owner/);
      return offline ? Promise.reject(new Error("Offline")) : Promise.resolve(response);
    },
  });
  if (withSnapshot) vm.runInContext(snapshot, context);
  vm.runInContext(main, context);
  return { grid, status };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));
const children = (node) => node.children.filter((child) => child.type === "tag");

function projectIndex(html) {
  assert.doesNotMatch(html, /\bonerror\s*=|class="tags"/i);
  const headingIds = new Set();
  return children(parseDocument(html)).map((section) => {
    assert.equal(section.name, "section");
    const [heading, region] = children(section);
    assert.equal(DomUtils.getElementsByTagName("h2", section).length, 1);
    assert.equal(heading.name, "h2");
    assert.ok(heading.attribs.id);
    assert.equal(region.attribs.role, "region");
    assert.equal(region.attribs.tabindex, "0");
    assert.equal(region.attribs["aria-labelledby"], heading.attribs.id);
    assert.ok(!headingIds.has(heading.attribs.id));
    headingIds.add(heading.attribs.id);
    const [list] = children(region);
    assert.equal(list.name, "ul");
    const items = children(list);
    assert.ok(items.length, "Empty groups are omitted");
    let previousUpdate = Infinity;
    const names = items.map((item) => {
      assert.equal(item.name, "li");
      const links = DomUtils.getElementsByTagName("a", item);
      assert.equal(links.length, 1);
      const [link] = links;
      assert.deepEqual(children(item), [link]);
      assert.match(link.attribs.href, /^https:\/\/github\.com\//);
      assert.equal(link.attribs.target, "_blank");
      assert.equal(link.attribs.rel, "noopener noreferrer");
      const [heading] = DomUtils.getElementsByTagName("h3", link);
      const name = DomUtils.textContent(heading);
      assert.ok(heading.attribs.id);
      assert.equal(link.attribs["aria-labelledby"], heading.attribs.id);
      assert.equal(link.attribs.href, `https://github.com/ian030590/${encodeURIComponent(name)}`);
      const [image] = DomUtils.getElementsByTagName("img", link);
      assert.equal(image.attribs.src, `https://opengraph.githubassets.com/1/ian030590/${encodeURIComponent(name)}`);
      assert.equal(image.attribs.alt, "");
      assert.equal(image.attribs.width, "1200");
      assert.equal(image.attribs.height, "600");
      assert.equal(image.attribs.loading, "lazy");
      assert.equal(image.attribs.decoding, "async");
      const [updated] = DomUtils.getElementsByTagName("time", link);
      const timestamp = Date.parse(updated.attribs.datetime);
      assert.ok(timestamp <= previousUpdate, `Out-of-order update for ${name}`);
      previousUpdate = timestamp;
      assert.match(DomUtils.textContent(updated), /^\d{4}\/\d{2}\/\d{2}$/);
      assert.equal(DomUtils.textContent(updated), new Date(timestamp).toISOString().slice(0, 10).replaceAll("-", "/"));
      const [stars] = children(updated.parent);
      const count = DomUtils.textContent(stars);
      assert.match(count, /^\d+$/);
      assert.equal(stars.attribs["aria-label"], `${count} 顆星`);
      const [starIcon] = children(stars);
      assert.equal(starIcon.name, "svg");
      assert.equal(starIcon.attribs["aria-hidden"], "true");
      assert.doesNotMatch(DomUtils.textContent(updated.parent), /在 GitHub 查看|已封存|更新於|顆星/);
      return name;
    });
    return [DomUtils.textContent(heading), names];
  });
}

const snapshotIndex = [
  ["視覺與復健練習", ["OcuTrain", "FlyingMoo", "OcuDrive", "RehabTrainerHub"]],
  ["臨床與研究流程", ["NTUHNotifier2", "NTUHNotifier", "EzEMR"]],
  ["文件與日常工具", ["FormatConverter", "PDFSeparater", "PDFDecrypter", "PDFCombiner", "ZhBible", "EzReceipt"]],
  ["開發工具與其他", ["ClaudeBrainCodexHands"]],
  ["已封存作品", ["VisionTrainer", "StrokeTrainer"]],
];

for (const options of [{ offline: true }, {}]) {
  const page = loadProjects({ ok: false }, options);
  assert.deepEqual(projectIndex(page.grid.innerHTML), snapshotIndex, "Sorted snapshot renders before the request finishes");
  assert.match(page.status.textContent, /2026-11-09/);
  const saved = page.grid.innerHTML;
  await settle();
  assert.equal(page.grid.innerHTML, saved, "Offline/rate-limited requests preserve saved projects");
  assert.match(page.status.textContent, /2026-11-09/);
}

const repo = (name, fields = {}) => ({
  name,
  html_url: `https://github.com/ian030590/${encodeURIComponent(name)}`,
  updated_at: "2026-11-09T05:40:11Z",
  stargazers_count: 0,
  topics: ["unused-topic"],
  ...fields,
});
const hostileName = '<b>New & "Unsafe"</b>';
const excludedRepos = [
  repo("IAN030590"),
  repo("MyPortfolio"),
  repo("Fork", { fork: true, archived: true }),
  repo("Private", { private: true }),
];
const records = [
  repo(hostileName, { description: '<script>alert("x")</script>', stargazers_count: 3 }),
  repo("FlyingMoo", { description: "中文保留 / " }),
  repo("NTUHNotifier2", { updated_at: "2026-11-11T07:00:00Z" }),
  repo("OcuTrain", { archived: true }),
  repo("ZArchived", { archived: true, updated_at: "2026-11-12T00:00:00Z" }),
  repo("OcuDrive", { description: "English first / 中文在後", updated_at: "2027-01-01T01:00:00+08:00" }),
  repo("EzStorage", { description: null }),
  repo("NewerProject", { updated_at: "2026-11-10T05:40:11Z" }),
  repo("ClaudeBrainCodexHands", { updated_at: "2026-11-01T05:40:11Z" }),
  repo("EzEMR", { description: "臨床工具 /  / English detail" }),
  repo("rEHABtRAINERhUB", { description: "中文說明 / English summary" }),
  repo("NTUHNotifier"),
  ...excludedRepos,
];
const live = loadProjects({ ok: true, json: async () => records });
await settle();
assert.deepEqual(projectIndex(live.grid.innerHTML), [
  ["視覺與復健練習", ["OcuDrive", "rEHABtRAINERhUB", "FlyingMoo"]],
  ["臨床與研究流程", ["NTUHNotifier2", "EzEMR", "EzStorage", "NTUHNotifier"]],
  ["開發工具與其他", ["NewerProject", hostileName, "ClaudeBrainCodexHands"]],
  ["已封存作品", ["ZArchived", "OcuTrain"]],
]);
assert.match(live.grid.innerHTML, /<p>中文說明<\/p>/);
assert.match(live.grid.innerHTML, /<p>臨床工具<\/p>/);
assert.match(live.grid.innerHTML, /<p>English first \/ 中文在後<\/p>/);
assert.match(live.grid.innerHTML, /<p>中文保留 \/ <\/p>/);
assert.match(live.grid.innerHTML, />EzStorage<\/h3>\s*<div class="project-meta">/);
assert.match(live.grid.innerHTML, /&lt;b&gt;New &amp; &quot;Unsafe&quot;&lt;\/b&gt;/);
assert.match(live.grid.innerHTML, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
assert.doesNotMatch(live.grid.innerHTML, /<script>|<b>|English summary|unused-topic/);
assert.equal((live.grid.innerHTML.match(/aria-label="3 顆星"/g) || []).length, 1);
assert.equal((live.grid.innerHTML.match(/aria-label="0 顆星"/g) || []).length, records.length - excludedRepos.length - 1);
assert.match(live.grid.innerHTML, /datetime="2027-01-01T01:00:00\+08:00">2026\/12\/31<\/time>/);
const failedImage = { hidden: false, matches: (selector) => selector === ".project-preview img" };
live.grid.onImageError({ target: failedImage });
assert.equal(failedImage.hidden, true);
assert.match(live.status.textContent, /已同步/);

const excluded = loadProjects({ ok: true, json: async () => excludedRepos });
await settle();
assert.doesNotMatch(excluded.grid.innerHTML, /<section\b|<h3>/);
assert.match(excluded.grid.innerHTML, /尚無/);

const malformed = loadProjects({ ok: true, json: async () => ({ message: "Unexpected response" }) });
await settle();
assert.deepEqual(projectIndex(malformed.grid.innerHTML), snapshotIndex);

const noSnapshot = loadProjects(null, { offline: true, withSnapshot: false });
await settle();
assert.match(noSnapshot.grid.innerHTML, /github.com\/ian030590\?tab=repositories/);
assert.match(noSnapshot.status.textContent, /無法更新/);

console.log("Project checks passed: snapshot and live sorting, accessible scrollers, previews and fallback, stars, UTC dates, descriptions, exclusions and offline states.");
