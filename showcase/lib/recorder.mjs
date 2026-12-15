/**
 * Records the page as it plays: Chrome's own screencast hands over each frame it paints,
 * with the time it was painted, and ffmpeg lays them on a steady 30 fps timeline.
 */
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function startRecording(page, { dir, width, height, quality = 92 }) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  const pending = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const name = `f${String(frames.length).padStart(6, '0')}.jpg`;
    frames.push({ name, t: metadata.timestamp });
    pending.push(writeFile(path.join(dir, name), Buffer.from(data, 'base64')));
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const start = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  await start();
  // A new document stops the screencast in some Chrome versions; pick it up again.
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) start().catch(() => {}); });

  return {
    frames,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      await Promise.all(pending);
      return frames;
    },
  };
}

/** Turns the frames into an mp4: each frame held until the next one was painted. */
export async function encode(frames, { dir, out, fps = 30, width, height }) {
  if (frames.length < 2) throw new Error('No frames were recorded.');
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const next = frames[i + 1]?.t ?? frames[i].t + 1 / fps;
    lines.push(`file '${frames[i].name}'`, `duration ${Math.max(0.001, next - frames[i].t).toFixed(4)}`);
  }
  lines.push(`file '${frames.at(-1).name}'`);
  const list = path.join(dir, 'frames.txt');
  await writeFile(list, lines.join('\n'));
  const args = [
    '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', `scale=${width}:${height}:flags=lanczos,fps=${fps},format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-movflags', '+faststart', out,
  ];
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: 'inherit' });
    p.on('error', (e) => reject(new Error(`ffmpeg could not start (${e.message}). Install it: brew install ffmpeg`)));
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
  return out;
}
