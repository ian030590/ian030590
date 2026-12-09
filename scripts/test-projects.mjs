import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { DomUtils, parseDocument } from "htmlparser2";
import { icon } from "../src/lib/icons.js";

const main = readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
const snapshot = readFileSync(new URL("../js/projects-data.js", import.meta.url), "utf8");
const projectsPage = readFileSync(new URL("../src/pages/projects.astro", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
const disabledRule = css.match(/\.project-carousel button:disabled\s*\{([^}]+)\}/)?.[1] || "";
assert.match(disabledRule, /visibility:\s*hidden/, "Unavailable arrows must disappear");
assert.match(disabledRule, /pointer-events:\s*none/, "A fading arrow must release the card below it");
assert.doesNotMatch(disabledRule, /(?:display|position|margin|padding|width):/, "Hiding an arrow must not affect layout");
assert.match(css, /\.project-slide\s*\{[^}]*scroll-snap-align:\s*start/);
for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const surfaces = selectors.split(",").filter(s =>
    /\.(?:projects-grid|project-(?:group|carousel|scroller))(?:\[[^\]]+\]|:has\([^)]+\))?\s*$/.test(s));
  for (const surface of surfaces) {
    assert.doesNotMatch(surface, /:has\(|\[data-(?:at-|overflow)/, "Arrow state must affect only the controls");
    for (const [, paint] of declarations.matchAll(/(?:^|;)\s*(?:background(?:-color|-image)?|(?:-webkit-)?backdrop-filter|box-shadow|border|mask|clip-path)\s*:\s*([^;]+)/g)) {
      assert.match(paint.trim(), /^(?:transparent|none|0)$/, "The track and its wrappers must leave the page background clear");
    }
  }
}
assert.doesNotMatch(css, /\.project-card[^{}]*\{[^}]*text-decoration(?:-line)?:[^;}]*underline/,
  "Hover and focus on cards must leave their text undecorated");
assert.match(projectsPage, /data-star-icon=\{icon\("star"\)\}/);
assert.match(projectsPage, /data-prev-icon=\{icon\("arrow_back"\)\}/);
assert.match(projectsPage, /data-next-icon=\{icon\("arrow_forward"\)\}/);
assert.doesNotMatch(projectsPage, /role="status"/, "The page has no project sync announcement");
const [noscript] = DomUtils.getElementsByTagName("noscript", parseDocument(projectsPage));
const [fallbackLink] = DomUtils.getElementsByTagName("a", noscript);
assert.equal(fallbackLink?.attribs.href, "https://github.com/ian030590?tab=repositories");

function loadProjects(response, { offline = false, withSnapshot = true, carousel } = {}) {
  const grid = {
    innerHTML: "",
    dataset: { starIcon: icon("star"), prevIcon: icon("arrow_back"), nextIcon: icon("arrow_forward") },
    querySelectorAll: () => carousel ? [carousel.group] : [],
    addEventListener(type, listener, capture) {
      assert.equal(type, "error");
      assert.equal(capture, true, "A delegated image error handler must capture non-bubbling errors");
      this.onImageError = listener;
    },
  };
  const context = vm.createContext({
    window: {},
    clearTimeout, setTimeout,
    ResizeObserver: class {
      constructor(resize) { carousel.resize = resize; }
      observe(track) { assert.equal(track, carousel.track); }
      disconnect() { carousel.disconnected = true; }
    },
    localStorage: { getItem: () => null },
    document: {
      documentElement: { setAttribute() {} },
      get activeElement() { return carousel?.focused; },
      querySelectorAll: (selector) => selector === "#projects-grid, #article-content" ? [grid] : [],
      querySelector: () => null,
      getElementById: (id) => id === "projects-grid" ? grid : null,
    },
    fetch: (url) => {
      assert.match(url, /type=owner/);
      return offline ? Promise.reject(new Error("Offline")) : Promise.resolve(response);
    },
  });
  if (withSnapshot) vm.runInContext(snapshot, context);
  vm.runInContext(main, context);
  return { grid };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));
const children = (node) => node.children.filter((child) => child.type === "tag");

function projectIndex(html) {
  assert.doesNotMatch(html, /\bonerror\s*=|class="tags"/i);
  const headingIds = new Set();
  return children(parseDocument(html)).map((section) => {
    assert.equal(section.name, "section");
    const [heading, carousel] = children(section);
    assert.equal(DomUtils.getElementsByTagName("h2", section).length, 1);
    assert.equal(heading.name, "h2");
    assert.ok(heading.attribs.id);
    assert.equal(section.attribs.role, "region");
    assert.equal(section.attribs["aria-roledescription"], "carousel");
    assert.equal(section.attribs["aria-labelledby"], heading.attribs.id);
    assert.ok(!headingIds.has(heading.attribs.id));
    headingIds.add(heading.attribs.id);
    const [prev, next, track, status] = children(carousel);
    for (const [button, label] of [[prev, "上一個專案"], [next, "下一個專案"]]) {
      assert.equal(button.name, "button");
      assert.equal(button.attribs.type, "button");
      assert.ok(Object.hasOwn(button.attribs, "disabled"), "Controls start hidden until their track is measured");
      assert.equal(button.attribs["aria-label"], label);
      assert.equal(button.attribs["aria-controls"], track.attribs.id);
      assert.equal(children(button)[0].name, "svg");
    }
    assert.equal(track.attribs.tabindex, "0");
    assert.equal(status.attribs.role, "status");
    assert.equal(status.attribs["aria-live"], "polite");
    assert.equal(DomUtils.textContent(status), "");
    const items = children(track);
    assert.ok(items.length, "Empty groups are omitted");
    let previousUpdate = Infinity;
    const names = items.map((item, i) => {
      assert.equal(item.attribs.role, "group");
      assert.equal(item.attribs["aria-roledescription"], "slide");
      assert.equal(item.attribs["aria-label"], `第 ${i + 1} 個，共 ${items.length} 個`);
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
  const saved = page.grid.innerHTML;
  await settle();
  assert.equal(page.grid.innerHTML, saved, "Offline/rate-limited requests preserve saved projects");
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
const failedImage = { hidden: false, matches: (selector) => selector === ".project-preview img, .article-visual img" };
live.grid.onImageError({ target: failedImage });
assert.equal(failedImage.hidden, true);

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
assert.match(noSnapshot.grid.innerHTML, /class="empty-state"/);

function carouselFixture(nativeScrollEnd, { count = 3, width = 760, cardWidth = 408.25 } = {}) {
  const carousel = {};
  const control = () => ({
    addEventListener(type, fn) { this[type] = fn; },
    focus(options) {
      if (options) assert.equal(options.preventScroll, true, "Transferring focus must not scroll the track or page");
      if (!this.disabled) carousel.focused = this;
    },
  });
  const prev = control();
  const next = control();
  const status = { textContent: "" };
  const track = Object.assign(control(), {
    clientWidth: width, scrollLeft: 0,
    get scrollWidth() { return Math.max(this.clientWidth, Math.round(32 + count * cardWidth + (count - 1) * 16)); },
    getBoundingClientRect: () => ({ left: 50 }),
    scrollBy({ left, behavior }) {
      assert.equal(behavior, undefined, "CSS controls scroll motion");
      this.destination = this.scrollLeft + left;
    },
  });
  if (nativeScrollEnd) track.onscrollend = null;
  track.children = Array.from({ length: count }, (_, i) => ({
    getBoundingClientRect: () => ({ left: 66 + i * (cardWidth + 16) - track.scrollLeft, width: cardWidth }),
    getAttribute: () => `第 ${i + 1} 個，共 ${count} 個`,
  }));
  const group = {
    querySelector: (selector) => selector === ".project-scroller" ? track : status,
    querySelectorAll: () => [prev, next],
  };
  return Object.assign(carousel, { group, track, prev, next, status });
}

for (const nativeScrollEnd of [true, false]) {
  const carousel = carouselFixture(nativeScrollEnd);
  const { track, prev, next, status } = carousel;
  const middle = 424.25; // One card and its gap.
  const end = track.scrollWidth - track.clientWidth;
  const finish = async () => {
    if (nativeScrollEnd) track.scrollend();
    else { track.scroll(); await new Promise((resolve) => setTimeout(resolve, 180)); }
  };
  let release;
  const response = new Promise((resolve) => { release = resolve; });
  loadProjects({ ok: true, json: () => response }, { carousel });
  assert.ok(prev.disabled && !next.disabled);
  assert.equal(status.textContent, "");
  next.focus();
  next.click();
  assert.equal(track.destination, middle);
  track.scrollLeft = 47;
  next.click();
  assert.equal(track.destination, end, "Rapid clicks can reach the last card at the right edge");
  track.scrollLeft = middle;
  // A scrollend for the superseded scroll may arrive before the final snap.
  if (nativeScrollEnd) track.scrollend();
  assert.equal(status.textContent, "");
  track.scrollLeft = end;
  await finish();
  const last = track.children.at(-1).getBoundingClientRect();
  const rightInset = track.getBoundingClientRect().left + track.clientWidth - (last.left + last.width);
  assert.ok(Math.abs(rightInset - 16) <= 1, "The last card finishes fully visible at the track's right inset");
  assert.ok(next.disabled && !prev.disabled);
  assert.equal(carousel.focused, prev);
  assert.equal(status.textContent, "第 3 個，共 3 個");
  prev.click();
  assert.equal(track.destination, middle);
  track.scrollLeft = middle;
  await finish();
  assert.ok(!prev.disabled && !next.disabled, "Both arrows are available between the ends");
  assert.equal(status.textContent, "第 2 個，共 3 個");
  next.click();
  track.pointerdown();
  track.scrollLeft = 0;
  await finish();
  assert.ok(prev.disabled && !next.disabled);
  assert.equal(carousel.focused, next);
  assert.equal(status.textContent, "第 1 個，共 3 個");
  track.clientWidth = 1500;
  carousel.resize();
  assert.ok(prev.disabled && next.disabled, "Both arrows disappear when all cards fit");
  assert.equal(carousel.focused, track);
  track.clientWidth = 760;
  carousel.resize();
  assert.ok(prev.disabled && !next.disabled, "Only the next arrow returns when the track narrows");
  assert.equal(carousel.focused, track);
  release([]);
  await settle();
  assert.equal(carousel.disconnected, true);
}

// At the site's 1248px content width, three cards fit between the 16px scroll gutters.
const desktopCard = (1248 - 2 * 16) / 3;
for (const count of [3, 6]) {
  const carousel = carouselFixture(true, { count, width: 1280, cardWidth: desktopCard });
  const { track, prev, next } = carousel;
  loadProjects(null, { offline: true, carousel });
  assert.ok(prev.disabled);
  if (count === 3) {
    assert.ok(next.disabled, "A row that fits must not offer a few pixels of travel");
    continue;
  }
  const start = track.children[0].getBoundingClientRect().left;
  for (let index = 1; index <= count - 3; index++) {
    next.click();
    track.scrollLeft = track.destination;
    track.scrollend();
    assert.ok(!prev.disabled);
    assert.ok(Math.abs(track.children[index].getBoundingClientRect().left - start) < 1,
      "Every reachable card must land on the same leading edge as the first");
  }
  assert.ok(next.disabled);
  prev.click();
  assert.ok(Math.abs(track.destination - 2 * (desktopCard + 16)) < 1, "Previous leaves the final stop in one click");
}

console.log("Project checks passed: transparent tracks, stable snap positions, finite steps, focus, resize, sorted cards and offline states.");
