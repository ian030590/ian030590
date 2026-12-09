import { DomUtils, parseDocument } from 'htmlparser2';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = readdirSync('dist', { recursive: true }).filter(path => path.endsWith('.html'));
assert.ok(files.includes('index.html'));
for (const file of files) {
  const html = readFileSync(join('dist', file), 'utf8');
  assert.doesNotMatch(html, /居家復健訓練網/, file);
  if (file === 'index.html') {
    const dom = parseDocument(html);
    for (const theme of ['light', 'dark']) {
      const src = `/assets/trainerhub-lobby-${theme}.webp`;
      assert.ok(DomUtils.findOne(node => node.name === 'img' && node.attribs.src === src, dom.children), src);
      assert.ok(statSync(join('dist', src)).isFile(), src);
    }
  }
  if (file.startsWith('content/')) {
    assert.deepEqual(readFileSync(join('dist', file)), readFileSync(join('.generated/public', file)), file);
    const dom = parseDocument(html);
    const blocks = DomUtils.findAll(node => node.attribs.class === 'article-trainerhub-cta', dom.children);
    assert.equal(blocks.length, 1, file);
    const links = DomUtils.findAll(node => node.name === 'a', blocks[0].children);
    assert.equal(links.length, 1, file);
    assert.equal(links[0].attribs.href, 'https://trainerhub.cc/', file);
    assert.equal(DomUtils.textContent(links[0]), '前往居家訓練網（Rehab Trainer Hub）', file);
  } else {
    assert.doesNotMatch(html, /material-symbols-outlined|Material\+Symbols/, file);
  }
}
console.log('Built icon, TrainerHub screenshot and static article copy checks passed.');
