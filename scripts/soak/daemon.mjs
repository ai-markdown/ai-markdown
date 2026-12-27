/* global process, setTimeout, clearTimeout */
import { connect, createServer } from 'node:net';
import { chmodSync, rmSync, openSync, closeSync, lstatSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

export async function listen(path, handle) {
  // Only the owner of the SQLite lock may replace a stale socket.
  const existing = lstatSync(path, { throwIfNoEntry: false });
  if (existing) {
    if (!existing.isSocket() || existing.uid !== process.getuid())
      throw Error('Controller socket path is already in use');
    rmSync(path);
  }
  const server = createServer((client) => {
    client.setEncoding('utf8');
    client.once('error', () => client.destroy());
    client.setTimeout(10000, () => client.destroy());
    let line = '';
    client.on('data', (chunk) => {
      line += chunk;
      if (line.length > 65536) {
        client.destroy();
        return;
      }
      if (!line.includes('\n')) return;
      client.removeAllListeners('data');
      try {
        const result = handle(JSON.parse(line));
        client.end(JSON.stringify(result) + '\n');
      } catch (error) {
        client.end(JSON.stringify({ error: error.message, exitCode: error.exitCode }) + '\n');
      }
    });
  });
  const previous = process.umask(0o077);
  try {
    server.listen(path);
    await once(server, 'listening');
    chmodSync(path, 0o600);
  } finally {
    process.umask(previous);
  }
  return () => new Promise((resolve) => server.close(resolve));
}
export async function forward(path, request) {
  const observer = request.command === 'status';
  for (let attempt = 0; attempt < 10; attempt++) {
    const client = connect(path);
    client.setEncoding('utf8');
    client.setTimeout(observer ? 1000 : 15000, () =>
      client.destroy(Error('Controller did not reply. Check status before retrying.'))
    );
    try {
      await once(client, 'connect');
    } catch (error) {
      if (!['ENOENT', 'ECONNREFUSED'].includes(error.code)) throw error;
      if (observer) return null;
      await sleep(100);
      continue;
    }
    client.write(JSON.stringify(request) + '\n');
    let data = '';
    for await (const chunk of client) data += chunk;
    const result = JSON.parse(data);
    if (result.error) throw Object.assign(Error(result.error), { exitCode: result.exitCode });
    return result;
  }
  throw Error('Writer occupied. Check status before retrying.');
}

export function detach(logDir, argv) {
  const log = openSync(join(logDir, 'controller.log'), 'a', 0o600);
  let child;
  try {
    child = spawn(process.execPath, [process.argv[1], ...argv.filter((a) => a !== '--detach')], {
      detached: true,
      stdio: ['ignore', log, log, 'ipc'],
      env: process.env,
    });
  } finally {
    closeSync(log);
  }
  return new Promise((resolve, reject) => {
    // A lost handover does not authorize a second controller. Release the
    // launcher's IPC reference so a timeout can actually return to the user.
    let settled = false;
    const finish = (error, message) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child.connected) child.disconnect();
      child.unref();
      if (error) reject(error);
      else resolve(message);
    };
    const timer = setTimeout(() => finish(Error('Unknown handover. Check status before retrying.')), 120000);
    timer.unref();
    child.once('message', (message) => finish(null, message));
    child.once('error', finish);
    child.once('exit', () => finish(Error('Missing handover receipt. Check status before retrying.')));
  });
}
