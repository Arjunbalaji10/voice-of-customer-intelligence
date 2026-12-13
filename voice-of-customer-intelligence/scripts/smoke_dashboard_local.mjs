// Run after npm run build. Uses only the existing Node/Python runtimes.
// An isolated loopback port preserves any developer server already on port 3000.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../', import.meta.url));
const child = spawn(process.execPath, [path.join(root, 'frontend/node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3002'], {
  cwd: path.join(root, 'frontend'), windowsHide: true, stdio: 'ignore', env: { ...process.env, VOC_LOCAL_DEMO: 'true', VOC_PYTHON_PATH: process.env.VOC_PYTHON_PATH || path.join(root, '.venv/Scripts/python.exe') },
});
let spawnError;
child.on('error', error => { spawnError = error; });
const base = 'http://127.0.0.1:3002';
// Match approved logical Host/Origin for route tests; transport remains loopback.
// Also explicitly test rejection when the actual non-approved port is sent.
const headers = { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'Content-Type': 'application/json' };
function post(endpoint, body, contentType = headers["Content-Type"]) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const request = httpRequest(`${base}/api/demo/${endpoint}`, { method: 'POST', headers: { ...headers, 'Content-Type': contentType, 'Content-Length': bytes.length } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, json: async () => JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    request.on('error', reject); request.end(bytes);
  });
}
function getLocal(pathname, method = 'GET', origin = headers.origin) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(base + pathname, { method, headers: { host: headers.host, origin } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, bytes: Buffer.concat(chunks), headers: response.headers }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end();
  });
}
try {
  let page;
  for (let i = 0; i < 60; i++) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error('Isolated server exited; check port 3002 is free.');
    try { page = await fetch(`${base}/demo`); if (page.ok) break; } catch { /* Wait for Next.js startup. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.equal(page?.status, 200);
  const html = await page.text(); assert.ok(html.includes('Load Sample Dataset')); assert.ok(html.includes('Open pipeline JSON report'));
  assert.ok(html.includes('AI Evaluation'));
  assert.equal((await fetch(base + '/demo/evaluation')).status, 404);
  const evaluation = await getLocal('/demo/evaluation');
  assert.equal(evaluation.status, 200);
  assert.match(evaluation.bytes.toString(), /AI Performance Evaluation/);
  assert.match(evaluation.bytes.toString(), /No evaluation report loaded/);
  const prefix = '/api/demo/evaluation?';
  assert.equal((await getLocal(prefix + 'format=json', 'POST', base)).status, 403);
  assert.equal((await getLocal(prefix + 'format=json&path=../anything', 'POST')).status, 400);
  for (const [format, extension] of [['json', 'json'], ['markdown', 'md']]) {
    const response = await getLocal(prefix + 'format=' + format, 'POST');
    const filename = '20261208T185836Z-bd0438959835.' + extension;
    assert.equal(response.status, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['content-disposition'], 'attachment; filename="' + filename + '"');
    assert.deepEqual(response.bytes, await readFile(path.join(root, 'artifacts/evaluation', filename)));
  }
  console.log('PASS: evaluation page, local access gates, fixed paths and byte-identical baseline downloads.');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  for (const endpoint of ['sample', 'search']) {
    assert.equal((await fetch(`${base}/api/demo/${endpoint}`, { method: 'POST', headers: { origin: base }, body: '{}' })).status, 403);
  }
  const response = await post('sample', {});
  assert.equal(response.status, 200); const report = await response.json();
  assert.deepEqual(report.collection.counts, { inserted: 250, duplicate: 0, rejected: 0 }); assert.equal(report.discovery.clusters.length, 10);
  assert.ok(report.discovery.root_cause.issues.every(issue => issue.status === 'insufficient_evidence'));
  const form = new FormData();
  form.append('file', new File([await readFile(path.join(root, 'fixtures/synthetic/root_cause/development.csv'))], 'development.csv'));
  const multipart = new Request(base, { method: 'POST', body: form });
  const development = await post('analyze', Buffer.from(await multipart.arrayBuffer()), multipart.headers.get('Content-Type'));
  assert.equal(development.status, 200);
  const devReport = await development.json();
  assert.deepEqual(devReport.collection.counts, { inserted: 33, duplicate: 1, rejected: 0 });
  assert.deepEqual(devReport.discovery.root_cause.issues.map(issue => issue.status),
    ['findings_available', 'contested', 'insufficient_evidence']);
  const devSearch = await post('search', { report: devReport, query: 'late arrival', complaints_only: true });
  assert.equal(devSearch.status, 200, 'search route validates generated root cause report');
  assert.ok((await devSearch.json()).hits.length);
  console.log('PASS: production fixture analysis, root cause states, report validation and search.');
  const records = new Map(report.analysis.records.map(r => [r.record_id, r]));
  for (const complaints_only of [true, false]) {
    for (const query of ['refund', 'appointment', 'late arrival', 'technician',
      'Technician did not arrive', 'Nobody showed up', 'zzzzzzzz']) {
      const search = await post('search', { report, query, complaints_only });
      assert.equal(search.status, 200);
      const { hits } = await search.json();
      if (query === 'zzzzzzzz') assert.deepEqual(hits, []);
      else assert.ok(hits.length > 0 && hits.length <= 8);
      for (const hit of hits) {
        const record = records.get(hit.record_id);
        assert.ok(record.model_input.includes(hit.quote));
        if (complaints_only) assert.ok(record.complaints.aspects.length);
        if (query === 'technician') {
          assert.equal(hit.method, 'exact_word');
          assert.match(hit.quote, /\btechnician\b/i);
          assert.ok(!('similarity' in hit));
        } else {
          assert.equal(hit.method, 'semantic');
          assert.ok(hit.similarity >= 0.5);
        }
      }
      if (query === 'Technician did not arrive' || query === 'Nobody showed up') {
        assert.ok(records.get(hits[0].record_id).complaints.topic_ids.includes('scheduling'));
      }
      console.log(JSON.stringify({ query, complaints_only, count: hits.length, method: hits[0]?.method, top: hits[0]?.similarity }));
    }
  }
  console.log('PASS: fresh production /demo, sample 250/0/0 with 10 clusters, search, empty results, security headers and local access gates. No remote requests.');
} finally {
  if (child.exitCode === null) { const exited = once(child, 'exit'); child.kill(); await exited; }
}
