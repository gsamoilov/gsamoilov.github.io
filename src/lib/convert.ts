// The file converter. FFmpeg (https://ffmpeg.org, GPL) runs in this browser, so files never leave the device. It's about
// 12 MB to fetch, once; pictures the browser can read and write itself don't need it.
import type { FFmpeg } from '@ffmpeg/ffmpeg';

export type Kind = 'picture' | 'audio' | 'video';
const FROM: Record<Kind, string> = {
  picture: 'jpg jpeg jfif png webp gif bmp tif tiff heic heif avif svg ico',
  audio: 'mp3 m4a wav ogg oga opus flac aac wma aif aiff amr',
  video: 'mp4 mov m4v webm mkv avi wmv flv 3gp mpg mpeg mts m2ts ts ogv',
};
const TO: Record<Kind, string[]> = {
  picture: ['jpg', 'png', 'webp', 'gif', 'bmp', 'tiff'],
  audio: ['mp3', 'm4a', 'wav', 'ogg', 'flac'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'gif'],
};
export const ACCEPT = ['image/*', 'audio/*', 'video/*', ...Object.values(FROM).flatMap((l) => l.split(' ').map((e) => `.${e}`))].join(',');
const MIME: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', tiff: 'image/tiff',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
};
const SAME: Record<string, string> = { jpeg: 'jpg', jfif: 'jpg', tif: 'tiff' };
export const extOf = (name: string) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();

export function kindOf({ name, type }: { name: string; type: string }): Kind | null {
  const ext = extOf(name), kinds = Object.keys(FROM) as Kind[];
  return kinds.find((k) => FROM[k].split(' ').includes(ext)) ?? ({ image: 'picture', audio: 'audio', video: 'video' } as const)[type.split('/')[0] as 'image'] ?? null;
}

/** What a file can become, in groups for the menu. The first one is the usual choice. */
export function targets(kind: Kind, name: string): [string, string[]][] {
  const ext = extOf(name), own = SAME[ext] ?? ext;
  const groups: [string, string[]][] = kind === 'picture' ? [['Picture', TO.picture], ...(ext === 'gif' ? [['Video', ['mp4', 'webm']] as [string, string[]]] : [])]
    : kind === 'audio' ? [['Sound', TO.audio]] : [['Video', TO.video], ['Sound only', TO.audio]];
  return groups.map(([g, list]) => [g, list.filter((t) => t !== own)]);
}

export type Stream = { codec_type: string; codec_name: string; pix_fmt?: string };
/** FFmpeg's options for each way to make a `to`, best first: video that already fits is copied over untouched, which takes a moment instead of minutes. */
export function recipes(to: string, kind: Kind, streams: Stream[]): string[][] {
  const video = streams.find((s) => s.codec_type === 'video'), audio = streams.find((s) => s.codec_type === 'audio');
  const sound: Record<string, string[]> = {
    mp3: ['-c:a', 'libmp3lame', '-q:a', '2'], m4a: ['-c:a', 'aac', '-b:a', '192k'], wav: ['-c:a', 'pcm_s16le'], ogg: ['-c:a', 'libvorbis', '-q:a', '5'], flac: ['-c:a', 'flac'],
  };
  if (sound[to]) return [...(to === 'm4a' && audio?.codec_name === 'aac' ? [['-vn', '-c:a', 'copy']] : []), ['-vn', ...sound[to]]];
  if (kind === 'picture' && to === 'gif') return [['-filter_complex', 'split[a][b];[a]palettegen[p];[b][p]paletteuse']];
  if (kind === 'picture' && TO.picture.includes(to)) return [['-frames:v', '1', ...(to === 'jpg' ? ['-q:v', '2'] : [])]];
  // a palette per frame: one for the whole clip means holding all of it in memory
  if (to === 'gif') return [['-filter_complex', "fps=12,scale='min(480,iw)':-2,split[a][b];[a]palettegen=stats_mode=single[p];[b][p]paletteuse=new=1"]];
  const even = ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p'];
  if (to === 'webm') return [[...even, '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-crf', '20', '-b:v', '4M', '-c:a', 'libvorbis']];
  if (to === 'avi') return [[...even, '-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'libmp3lame', '-q:a', '3']];
  const start = to === 'mkv' ? [] : ['-movflags', '+faststart'];
  const voice = audio?.codec_name === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k'];
  // shortcut: ultrafast makes bigger files, but one thread in a browser needs minutes for anything slower; upgrade to WebCodecs if that matters
  const encode = [...even, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', '-c:a', 'aac', '-b:a', '192k', ...start];
  return video?.codec_name === 'h264' && video.pix_fmt === 'yuv420p' ? [['-c:v', 'copy', ...voice, ...start], encode] : [encode];
}

/** An error whose message is written for the person converting. */
class Sorry extends Error {}

let engine: Promise<FFmpeg> | null = null;
const load = () => {
  if (!engine) {
    const mine = (engine = Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/core?url'), import('@ffmpeg/core/wasm?url')]).then(async ([{ FFmpeg }, core, wasm]) => {
      const f = new FFmpeg(), abs = (u: string) => new URL(u, location.href).href;
      await f.load({ coreURL: abs(core.default), wasmURL: abs(wasm.default) });
      await f.createDir('/in');
      return f;
    }));
    mine.catch(() => engine === mine && (engine = null));
  }
  return engine!;
};
/** Stops whatever is running; the next conversion starts a fresh engine. */
export function stop() {
  engine?.then((f) => f.terminate(), () => {});
  engine = null;
}

async function ffmpeg(file: File, kind: Kind, to: string, onProgress: (p: number) => void): Promise<Blob> {
  const f = await load().catch(() => { throw new Sorry("The converter didn't load. Check your connection and try again."); });
  const name = `x.${extOf(file.name) || 'bin'}`, out = `out.${to}`; // a plain name: FFmpeg reads things into a % or a dash
  const progress = ({ progress: p }: { progress: number }) => onProgress(Math.max(0, Math.min(1, p)));
  f.on('progress', progress);
  try {
    // read straight from the disk, so a big video isn't copied into memory first
    await f.mount('WORKERFS' as Parameters<FFmpeg['mount']>[0], { files: [new File([file], name)] }, '/in');
    await f.ffprobe(['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,pix_fmt', '-of', 'json', `/in/${name}`, '-o', 'about.json']);
    const streams: Stream[] = JSON.parse((await f.readFile('about.json', 'utf8')) as string).streams ?? [];
    if (streams.length && TO.audio.includes(to) && !streams.some((s) => s.codec_type === 'audio')) throw new Sorry('This video has no sound.');
    for (const args of recipes(to, kind, streams)) if ((await f.exec(['-y', '-i', `/in/${name}`, ...args, out])) === 0) return new Blob([(await f.readFile(out)) as Uint8Array<ArrayBuffer>], { type: MIME[to] });
    throw new Sorry("Couldn't convert this file. It may be damaged or protected.");
  } catch (e) {
    if (e instanceof Sorry) throw e;
    stop(); // it crashed, usually out of memory: that engine is no use any more
    throw new Sorry("Couldn't convert this file. It may be too big for this device.");
  } finally {
    f.off('progress', progress);
    await f.unmount('/in').catch(() => {});
    await f.deleteFile(out).catch(() => {});
  }
}

/** The browser's own way: null when it can't read the picture or write the format. */
async function paint(file: Blob, to: string): Promise<Blob | null> {
  const img = new Image(), url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight }), g = c.getContext('2d')!;
    if (to === 'jpg') (g.fillStyle = '#fff'), g.fillRect(0, 0, c.width, c.height); // JPG has no see-through parts
    g.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, MIME[to], 0.92));
    return blob?.type === MIME[to] ? blob : null; // Safari writes a PNG when it can't write WebP
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function convert(file: File, kind: Kind, to: string, onProgress: (p: number) => void): Promise<Blob> {
  const own = ['jpg', 'png', 'webp'].includes(to);
  return (own && (await paint(file, to))) || ffmpeg(file, kind, to, onProgress);
}
