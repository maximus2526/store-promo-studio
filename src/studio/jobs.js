// Job queue for the Studio: every action is a `node cli.js <command> …` child
// process (same code path as the terminal), run one at a time so renders don't
// fight for CPU. Output lines, render progress and status are kept in memory
// and streamed to the UI.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { EventEmitter } from 'node:events';

export const COMMANDS = new Set(['capture', 'prepare', 'direct', 'audio', 'video', 'mux', 'all', 'stills', 'social', 'publish', 'generate', 'presets', 'promo', 'variants', 'export']);
// args reach spawn() without a shell, so only control characters (except tab/newline) are refused
const SAFE_ARG = /^[^\u0000-\u0008\u000b-\u001f\u007f]*$/u;

export function createQueue(root) {
  const jobs = new Map();
  const order = [];
  const bus = new EventEmitter();
  bus.setMaxListeners(100);
  let running = null;
  let seq = 0;

  const publicJob = (j) => ({
    id: j.id, project: j.project, command: j.command, args: j.args, label: j.label,
    status: j.status, progress: j.progress, startedAt: j.startedAt, endedAt: j.endedAt, exitCode: j.exitCode,
    lines: j.lines.slice(-400),
  });
  const emit = (j, type, data) => bus.emit(j.id, { type, data, job: publicJob(j) });

  function pump() {
    if (running) return;
    const next = order.map((id) => jobs.get(id)).find((j) => j.status === 'queued');
    if (!next) return;
    running = next;
    next.status = 'running';
    next.startedAt = Date.now();
    const argv = [path.join(root, 'cli.js'), next.command, ...(next.target || next.project ? [next.target || next.project] : []), '--no-window', ...next.args];
    // own process group, so Stop also ends Chromium and ffmpeg started by the CLI
    const child = spawn(process.execPath, argv, { cwd: root, env: { ...process.env, FORCE_COLOR: '0' }, detached: process.platform !== 'win32' });
    next.child = child;
    emit(next, 'status');
    let buf = '';
    const onData = (chunk) => {
      buf += chunk.toString();
      const parts = buf.split(/\r|\n/);
      buf = parts.pop();
      for (const raw of parts) {
        const line = raw.trimEnd();
        if (!line) continue;
        const m = /(\d+)\/(\d+) frames · ([\d.]+) fps/.exec(line);
        if (m) {
          next.progress = { done: +m[1], total: +m[2], fps: +m[3] };
          emit(next, 'progress');
          continue; // the bar is redrawn constantly; keep it out of the log
        }
        next.lines.push(line);
        if (next.lines.length > 2000) next.lines.splice(0, next.lines.length - 2000);
        emit(next, 'line', line);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (code) => {
      if (buf.trim()) next.lines.push(buf.trim());
      next.exitCode = code;
      next.endedAt = Date.now();
      next.status = next.stopping ? 'stopped' : code === 0 ? 'done' : 'failed';
      delete next.child;
      running = null;
      emit(next, 'status');
      bus.emit('any', publicJob(next));
      pump();
    });
  }

  return {
    bus,
    list: () => order.map((id) => publicJob(jobs.get(id))).reverse(),
    get: (id) => (jobs.has(id) ? publicJob(jobs.get(id)) : null),
    // target: the project's config file (relative), resolved by the server; defaults to the name
    add({ project, target, command, args = [], label }) {
      if (!COMMANDS.has(command)) throw new Error(`unknown command "${command}"`);
      if (project && !/^[a-z0-9][a-z0-9-]{0,80}$/.test(project)) throw new Error('bad project name');
      const clean = args.map(String);
      for (const a of clean) if (a.length > 2000 || !SAFE_ARG.test(a)) throw new Error(`argument not allowed: ${a.slice(0, 60)}`);
      if (target && !/^(promo\.config\.json|projects\/[\w.-]+\.json)$/.test(target)) throw new Error('bad project file');
      const job = { id: `j${++seq}`, project, target, command, args: clean, label: label || `${command} ${project || ''}`.trim(), status: 'queued', progress: null, lines: [] };
      jobs.set(job.id, job);
      order.push(job.id);
      if (order.length > 200) jobs.delete(order.shift());
      bus.emit('any', publicJob(job));
      pump();
      return publicJob(job);
    },
    stop(id) {
      const j = jobs.get(id);
      if (!j) return false;
      if (j.status === 'queued') {
        j.status = 'stopped';
        emit(j, 'status');
        bus.emit('any', publicJob(j));
        return true;
      }
      if (j.child) {
        j.stopping = true;
        try {
          if (process.platform !== 'win32') process.kill(-j.child.pid, 'SIGTERM');
          else j.child.kill('SIGTERM');
        } catch {
          j.child.kill('SIGTERM');
        }
        return true;
      }
      return false;
    },
  };
}
