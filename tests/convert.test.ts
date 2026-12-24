import { resolve } from 'node:path';
// @ts-expect-error the core ships no types
import createCore from '@ffmpeg/core';
import { expect, it } from 'vitest';
import { kindOf, recipes, targets, type Stream } from '../src/lib/convert';

it('knows what a file is and what it can become', () => {
  expect(['IMG_1.HEIC', 'a.mov', 'b.mp3', 'c.pdf'].map((name) => kindOf({ name, type: '' }))).toEqual(['picture', 'video', 'audio', null]);
  expect(kindOf({ name: 'no-extension', type: 'video/mp4' })).toBe('video');
  expect(targets('video', 'a.mov')).toEqual([['Video', ['mp4', 'webm', 'mkv', 'avi', 'gif']], ['Sound only', ['mp3', 'm4a', 'wav', 'ogg', 'flac']]]);
  expect(targets('picture', 'a.jpeg')[0][1]).not.toContain('jpg');
});

it('makes every format from a mov, copying video that already fits', async () => {
  const core: any = await createCore({ locateFile: (p: string) => resolve('node_modules/@ffmpeg/core/dist/esm', p) } as any);
  core.setLogger(() => {}), core.setProgress(() => {});
  const run = async (f: string, ...args: string[]) => {
    await core[f](...args);
    const { ret } = core;
    core.reset();
    return ret;
  };
  const about = async (name: string): Promise<Stream[]> => {
    await run('ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,pix_fmt', '-of', 'json', name, '-o', 'about.json');
    return JSON.parse(core.FS.readFile('about.json', { encoding: 'utf8' })).streams;
  };
  // odd sizes, as screen recordings have
  await run('exec', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=161x121:r=10:d=1', '-f', 'lavfi', '-i', 'sine=d=1', '-c:v', 'mpeg4', '-c:a', 'aac', 'in.mov');
  const made: Record<string, string> = {};
  for (const to of targets('video', 'in.mov').flatMap(([, l]) => l)) {
    expect(await run('exec', '-y', '-i', 'in.mov', ...recipes(to, 'video', await about('in.mov'))[0], `out.${to}`)).toBe(0);
    made[to] = (await about(`out.${to}`)).map((s) => s.codec_name).join('+');
  }
  expect(made).toEqual({ mp4: 'h264+aac', webm: 'vp8+vorbis', mkv: 'h264+aac', avi: 'mpeg4+mp3', gif: 'gif', mp3: 'mp3', m4a: 'aac', wav: 'pcm_s16le', ogg: 'vorbis', flac: 'flac' });
  const [copy, encode] = recipes('mov', 'video', await about('out.mp4'));
  expect([copy.join(' '), encode[0]]).toEqual(['-c:v copy -c:a copy -movflags +faststart', '-vf']);
  // a still picture keeps its size
  await run('exec', '-y', '-i', 'in.mov', '-vf', 'scale=700:500', '-frames:v', '1', 'pic.png');
  for (const to of ['gif', 'bmp', 'tiff']) {
    expect(await run('exec', '-y', '-i', 'pic.png', ...recipes(to, 'picture', await about('pic.png'))[0], `pic.${to}`)).toBe(0);
    await run('ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', `pic.${to}`, '-o', 'size.txt');
    expect(core.FS.readFile('size.txt', { encoding: 'utf8' }).trim()).toBe('700,500');
  }
}, 30000);
