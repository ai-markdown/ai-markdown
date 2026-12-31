import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as yieldTurn } from 'node:timers/promises';
import { URL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { parseStage, transformStage } from '../../packages/engine/dist/index.js';

assert.ok(parentPort && Number.isSafeInteger(workerData) && workerData >= 0);
const documents = ['markdown', 'math', 'mermaid', 'code', 'math-seam-unclosed-tail'].map((name) =>
  readFileSync(new URL('../../corpus/documents/' + name + '.md', import.meta.url), 'utf8')
);
const lengths = [];
let active = false;
for (let index = workerData % documents.length; ; index = (index + 1) % documents.length) {
  const tree = transformStage(parseStage({ children: documents[index] }));
  assert.ok(tree.type === 'root' && tree.children.length > 0);
  lengths[index] ??= tree.children.length;
  assert.equal(tree.children.length, lengths[index]);
  if (!active) {
    parentPort.postMessage('active');
    active = true;
  }
  await yieldTurn();
}
