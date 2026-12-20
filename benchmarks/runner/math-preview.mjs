/* global performance, MutationObserver, PerformanceObserver, requestAnimationFrame */
// node scripts/test-math-preview.mjs --measure /path/to/built/baseline
// node scripts/test-math-preview.mjs --endurance [cycles per interval]
// The baseline has no preview. Compare equal-output work separately; never
// report an empty baseline frame as a faster rendering of the same formula.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { compare } from '../sentinel/compare.mjs';

const viewport = { width: 1280, height: 900 };
const controls = ['text', 'static', 'disabled', 'disabledSteady'];
const scenarios = ['inline', 'long', 'aligned-4', 'aligned-24', 'aligned-40'];
// Same-host release check only. See math-preview.md for calibration and scope.
const budget = {
  firstMs: 100,
  p95Ms: 50,
  over50Ms: 3,
  retainedBytes: 1024 * 1024,
  gzip: 28 * 1024,
  brotli: 25 * 1024,
};
const sizes = ({ code }) => ({ gzip: gzipSync(code).length, brotli: brotliCompressSync(code).length });
const digest = ({ code }) => createHash('sha256').update(code).digest('hex');
const p95 = (values) => values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

async function initialize(browser, { code, style }) {
  const page = await browser.newPage({ viewport });
  await page.setContent('<!doctype html><div id="root"></div>');
  await page.addStyleTag({ content: style });
  await page.addScriptTag({ content: code });
  await page.evaluate(async () => {
    await window.update({ content: 'warm $x_i$' });
    await document.fonts.ready;
    const font = await document.fonts.load('16px KaTeX_Main', '2');
    if (!font.length) throw Error('KaTeX_Main not loaded');
  });
  const session = await page.context().newCDPSession(page);
  const heap = async () => {
    await session.send('HeapProfiler.collectGarbage');
    return (await session.send('Runtime.getHeapUsage')).usedSize;
  };
  return { page, heap, session };
}

async function control(name) {
  const host = document.getElementById('root');
  const source = Array.from({ length: 32 }, (_, i) => 'Paragraph ' + i + ' **stable** [link](/doc)\n\n').join('');
  // Switching grammar can invalidate the cached prefix on the first
  // update. Keep that workload and also time a consistently disabled run.
  const steady = name === 'disabledSteady';
  const math = name !== 'disabled' && !steady;
  await window.update(steady ? { content: source, math: false } : { content: source });
  const start = performance.now();
  let firstMs;
  for (let i = 0; i < 24; i++) {
    const content = source + (name === 'static' ? '$x_i$' : 'plain') + ' word'.repeat(i + 1);
    await window.update({ content, streaming: name !== 'static', math });
    void host.offsetHeight;
    if (!i) firstMs = performance.now() - start;
  }
  return {
    firstMs,
    workMs: performance.now() - start,
    text: host.textContent,
    formulas: host.querySelectorAll('.katex-html').length,
  };
}

async function preview({ name, count }) {
  const host = document.getElementById('root');
  const rows = Number(name.split('-')[1] ?? 0);
  const prefix =
    'Keep $z_i$.\n\n' +
    (name === 'long' ? 'Completed paragraph with **emphasis** and [link](/doc).\n\n'.repeat(256) : '');
  const body = rows
    ? '$$\n\\begin{aligned}\n' + Array.from({ length: rows }, (_, i) => 'x_{' + i + '} &= ' + i).join(' \\\\\n')
    : 'Inline $x_i';
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  await window.update({ content: prefix, streaming: true });
  await frame();
  const first = host.querySelector('.katex-html');
  const before = first.getBoundingClientRect().top;
  let changes = 0;
  const observer = new MutationObserver(() => changes++);
  observer.observe(first, { childList: true, characterData: true, subtree: true });
  const longTasks = [];
  const record = (entries) => longTasks.push(...entries.map((entry) => entry.duration));
  const tasks = new PerformanceObserver((list) => record(list.getEntries()));
  tasks.observe({ type: 'longtask' });
  const timings = [],
    heights = [];
  for (let step = 0; step < count; step++) {
    await frame();
    const content = prefix + body + '+1'.repeat(step + 1);
    const start = performance.now();
    await window.update({ content, streaming: true });
    // Wait for actual committed progress, including the adapter's rAF.
    // Every step is a strict append so retaining stale output cannot pass.
    while (true) {
      const nodes = host.querySelectorAll('.katex-html');
      if (nodes.length === 2 && nodes[1].textContent.split('+').length === step + 2) break;
      if (performance.now() - start > 2000) throw Error(name + ' no progress at step ' + step);
      await frame();
    }
    heights.push(host.offsetHeight);
    timings.push(performance.now() - start);
    if (!first.isConnected || first.getBoundingClientRect().top !== before) throw Error('Earlier formula shifted');
  }
  observer.disconnect();
  record(tasks.takeRecords());
  tasks.disconnect();
  await window.update({ content: 'after', streaming: false });
  await frame();
  if (host.querySelector('.katex')) throw Error('Preview survived reset');
  return { timings, changes, longTasks, heightChange: Math.max(...heights) - Math.min(...heights) };
}

async function adapterMetrics(browser, adapter, bundles) {
  const samples = Object.fromEntries(controls.map((name) => [name, { baseline: [], candidate: [] }]));
  const sizesByVersion = Object.fromEntries(Object.entries(bundles).map(([key, b]) => [key, sizes(b)]));
  const cells = {};
  const controlTimings = {};
  for (let i = 0; i < 7; i++) {
    const order = ['baseline', 'candidate'];
    if (i % 2) order.reverse();
    for (const revision of order) {
      const { page, heap } = await initialize(browser, bundles[revision]);
      try {
        for (const name of controls) {
          const sample = await page.evaluate(control, name);
          assert.equal(sample.formulas, name === 'static' ? 1 : 0);
          if (i) samples[name][revision].push({ ...sample, heapBytes: await heap() });
        }
      } finally {
        await page.close();
      }
    }
  }
  for (const [name, { baseline, candidate }] of Object.entries(samples)) {
    assert(
      [...baseline, ...candidate].every((s) => s.text === baseline[0].text),
      name + ' control output drift'
    );
    cells[name] = { time: compare(baseline, candidate), heap: compare(baseline, candidate, 'heapBytes') };
    const times = (rows) => rows.map(({ firstMs, workMs }) => ({ firstMs, remainingMs: workMs - firstMs }));
    controlTimings[name] = { baseline: times(baseline), candidate: times(candidate) };
  }
  const { page, heap } = await initialize(browser, bundles.candidate);
  const previews = {};
  try {
    await page.evaluate(preview, { name: 'inline', count: 4 });
    for (const name of scenarios) {
      const { timings, changes, longTasks, heightChange } = await page.evaluate(preview, { name, count: 24 });
      assert.equal(changes, 0, name + ' changed earlier math');
      previews[name] = {
        firstMs: timings[0],
        p95Ms: p95(timings.slice(1)),
        over50Ms: timings.filter((t) => t > 50).length,
        changes,
        longTasks,
        heightChange,
        timings,
      };
    }
    const start = await heap();
    await page.evaluate(preview, { name: 'inline', count: 128 });
    const retainedBytes = (await heap()) - start;
    return {
      adapter,
      baselineSha256: digest(bundles.baseline),
      sizesByVersion,
      cells,
      controlTimings,
      previews,
      retainedBytes,
    };
  } finally {
    await page.close();
  }
}

function assess({ adapter, previews, retainedBytes, cells, sizesByVersion }) {
  const failures = [];
  const check = (name, field, value) => {
    if (value > budget[field]) failures.push(`${adapter}/${name} ${field} ${value} > ${budget[field]}`);
  };
  for (const [name, result] of Object.entries(previews)) {
    for (const field of ['firstMs', 'p95Ms', 'over50Ms']) check(name, field, result[field]);
  }
  check('after reset', 'retainedBytes', retainedBytes);
  for (const field of ['gzip', 'brotli']) {
    check('bundle', field, sizesByVersion.candidate[field] - sizesByVersion.baseline[field]);
  }
  for (const [name, result] of Object.entries(cells)) {
    for (const [field, verdict] of Object.entries(result)) {
      if (verdict.regression || verdict.inconclusive) {
        failures.push(`${adapter}/${name} ${field} ${verdict.regression ? 'regression' : 'inconclusive, rerun'}`);
      }
    }
  }
  return failures;
}

const enduranceBudget = {
  heapBytes: budget.retainedBytes,
  nodes: 16,
  jsEventListeners: 0,
  documents: 0,
  p95Ms: 1000 / 60,
};

// One page and one root across all intervals. Return primitives only, so
// the measurement harness cannot pin old formulas across forced collection.
async function streamInterval({ start, cycles }) {
  const host = document.getElementById('root');
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const timings = [];
  let closures = 0;
  let cancellations = 0;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ': ' + window.markdownRoot.textContent.slice(0, 120));
  };
  if (!start) {
    let root = host.querySelector('.katex-html');
    while (root.parentElement !== host) root = root.parentElement;
    window.markdownRoot = root;
  }
  for (let cycle = start + 1; cycle <= start + cycles; cycle++) {
    const show = async (content, expected, closed = false) => {
      const now = performance.now();
      await window.update({ content, streaming: true });
      while (true) {
        const nodes = host.querySelectorAll('.katex-html');
        const node = nodes[0];
        if (
          nodes.length === 1 &&
          node.textContent.replace(/[\s\u200b]/g, '') === expected &&
          host.querySelectorAll('annotation').length === Number(closed) &&
          node.offsetHeight &&
          node.offsetWidth &&
          node.checkVisibility({ visibilityProperty: true })
        )
          break;
        check(performance.now() - now < 2000, 'No visible progress in cycle ' + cycle + ' for ' + content);
        await frame();
      }
      check(window.markdownRoot.contains(host.querySelector('.katex-html')), 'Root replaced');
      if (closed) closures++;
      else timings.push(performance.now() - now);
    };
    const source = 'Turn ' + cycle + ' $x_{' + cycle + '}';
    const glyphs = 'x' + cycle;
    await show(source, glyphs);
    for (let n = 1; n <= 16; n++) {
      const suffix = '+1'.repeat(n);
      await show(source + suffix, glyphs + suffix);
    }
    await show(source + '+1', glyphs + '+1');
    await show(source + '+1$', glyphs + '+1', true);
    await show('$$\n\\ce{NaCl}+' + cycle, 'NaCl+' + cycle);

    // Both updates commit, but the first one's scheduled preview has no
    // animation frame to run before cancellation. Check late mutations too.
    const content = 'Cancel $z+' + cycle;
    await window.update({ content, streaming: true });
    await window.update(cycle % 2 ? { content, math: false, streaming: true } : { content, streaming: false });
    const quiet = async (text) => {
      const clean = () =>
        window.markdownRoot.textContent === text && !host.querySelector('.katex,.katex-error,annotation');
      check(clean(), 'Stale result after cancellation or reset');
      let changed = false;
      const observer = new MutationObserver(() => {
        changed = true;
      });
      observer.observe(host, { childList: true, characterData: true, subtree: true });
      await frame();
      await frame();
      observer.disconnect();
      check(!changed && clean() && window.markdownRoot.isConnected, 'Late update in cycle ' + cycle);
    };
    await quiet(content);
    cancellations++;
    await window.update({ content: 'ready', streaming: false });
    await quiet('ready');
  }
  return { timings, closures, cancellations };
}

async function endurance(browser, adapter, bundle, cycles) {
  const { page, session, heap } = await initialize(browser, bundle);
  const intervals = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    for (let i = 0; i < 10; i++) {
      const start = performance.now();
      const { timings, closures, cancellations } = await page.evaluate(streamInterval, { start: i * cycles, cycles });
      assert.deepEqual(errors, []);
      assert.equal(timings.length, 19 * cycles);
      assert.equal(closures, cycles);
      assert.equal(cancellations, cycles);
      const heapBytes = await heap();
      const dom = await session.send('Memory.getDOMCounters');
      const sample = {
        elapsedMs: performance.now() - start,
        heapBytes,
        ...dom,
        previews: timings.length,
        closures,
        cancellations,
        p95Ms: p95(timings),
        timings,
      };
      intervals.push(sample);
      console.log(
        adapter,
        i || 'warmup',
        Math.round(sample.elapsedMs) + 'ms',
        heapBytes,
        dom.nodes,
        sample.p95Ms.toFixed(1)
      );
    }
    // Compare three post-warmup snapshots at each end. A
    // single high heap or latency sample cannot decide the trend.
    const median = (values) => values.toSorted((a, b) => a - b)[1];
    const growth = {};
    const failures = [];
    for (const [key, limit] of Object.entries(enduranceBudget)) {
      const samples = intervals.slice(1).map((sample) => sample[key]);
      const first = median(samples.slice(0, 3));
      const last = median(samples.slice(-3));
      growth[key] = { first, last, delta: last - first };
      if (last - first > limit) failures.push(adapter + ' ' + key + ' grew by ' + (last - first));
    }
    if (growth.p95Ms.last > budget.p95Ms) failures.push(adapter + ' late P95 above ' + budget.p95Ms + ' ms');
    const elapsedMs = intervals.reduce((total, sample) => total + sample.elapsedMs, 0);
    return { adapter, elapsedMs, intervals, growth, failures };
  } finally {
    await page.close();
  }
}

export async function measure(adapters, bundle, { baseline, cycles }) {
  const browser = await chromium.launch();
  const directory = resolve(import.meta.dirname, '../results');
  mkdirSync(directory, { recursive: true });
  const started = Date.now();
  const output = resolve(directory, (baseline ? 'math-preview-' : 'math-endurance-') + started + '.json');
  const report = {
    started: new Date(started).toISOString(),
    cpu: cpus()[0]?.model,
    platform: platform(),
    arch: arch(),
    node: process.version,
    chromium: browser.version(),
    viewport,
    baseline,
    cycles,
    budget: baseline ? budget : { growth: enduranceBudget, lateP95Ms: budget.p95Ms },
    failures: [],
    results: [],
  };
  const save = () => {
    report.elapsedMs = Date.now() - started;
    writeFileSync(output, JSON.stringify(report, null, 2));
  };
  console.log(output);
  try {
    for (const adapter of adapters) {
      const candidate = await bundle(adapter);
      const result = baseline
        ? await adapterMetrics(browser, adapter, { baseline: await bundle(adapter, baseline), candidate })
        : await endurance(browser, adapter, candidate, cycles);
      report.results.push({ ...result, candidateSha256: digest(candidate) });
      report.failures.push(...(baseline ? assess(result) : result.failures));
      save();
      if (baseline)
        console.log(
          adapter,
          Object.fromEntries(Object.entries(result.previews).map(([name, v]) => [name, v.p95Ms.toFixed(1)])),
          result.retainedBytes
        );
    }
    assert.deepEqual(report.failures, [], 'Check math-preview timing and memory budgets, then rerun on the same host');
  } catch (error) {
    report.error = String(error);
    save();
    throw error;
  } finally {
    await browser.close();
  }
}
