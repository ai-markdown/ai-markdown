/* global process */
// Group leader. Do not start even the test launcher until the supervisor has
// durably recorded this process group. Its IPC pipe also guards the interval
// between losing the supervisor and a later host reconciliation.
import { spawn } from 'node:child_process';

let running = false,
  stopping = false;
process.on('SIGTERM', () => {
  stopping = true;
}); // The whole group receives this signal.
process.on('disconnect', () => {
  if (running) process.kill(-process.pid, 'SIGKILL');
});
process.once('message', ({ command, args }) => {
  if (!process.connected) return;
  if (stopping) {
    process.disconnect();
    return;
  }
  running = true;
  const child = spawn(command, args, { stdio: ['ignore', 1, 2] });
  let error;
  child.once('error', (e) => {
    error = e.message;
  });
  child.once('close', (exitCode, signal) => {
    running = false;
    if (process.connected)
      process.send({ exitCode, signal, error }, () => {
        if (process.connected) process.disconnect();
      });
  });
});
