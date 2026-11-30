// @vitest-environment node
/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const publicDir = resolve(root, 'public');

/** Lê largura, altura e tipo de cor do cabeçalho IHDR de um PNG. */
function pngInfo(path: string) {
  const buf = readFileSync(path);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] };
}

/** Tipo de cor 2 no IHDR: RGB sem canal alfa. */
const RGB = 2;

type Icon = { src: string; sizes: string; type: string; purpose?: string };
type Manifest = {
  name: string;
  short_name: string;
  lang: string;
  display: string;
  start_url: string;
  background_color: string;
  theme_color: string;
  icons: Icon[];
};

describe('manifesto e ícones da PWA (spec §14)', () => {
  const manifestPath = resolve(publicDir, 'manifest.webmanifest');

  it('o manifesto tem o nome, a língua, o modo e as cores do spec', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
    expect(manifest).toMatchObject({
      name: 'PAIÁ',
      short_name: 'PAIÁ',
      lang: 'pt-AO',
      display: 'standalone',
      start_url: '/',
      background_color: '#F7F4EE',
      theme_color: '#022147',
    });
  });

  it('declara 192 e 512 px e uma versão maskable de 512 px', () => {
    const { icons } = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
    const any = icons.filter((i) => (i.purpose ?? 'any') === 'any').map((i) => i.sizes);
    expect(any).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true);
  });

  it('cada ícone do manifesto existe, é PNG opaco e tem o tamanho declarado', () => {
    const { icons } = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
    for (const icon of icons) {
      expect(icon.type).toBe('image/png');
      const file = resolve(publicDir, icon.src.replace(/^\//, ''));
      expect(existsSync(file), icon.src).toBe(true);
      const { width, height, colorType } = pngInfo(file);
      expect(`${width}x${height}`).toBe(icon.sizes);
      // Fundo paper opaco: sem canal alfa, para não ficar preto nos lançadores que o ignoram.
      expect(colorType, icon.src).toBe(RGB);
    }
  });

  it('o index.html liga o manifesto, o apple-touch-icon de 180 px, o favicon e a cor do tema', () => {
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<meta name="theme-color" content="#022147" />');

    const apple = html.match(/<link rel="apple-touch-icon" href="([^"]+)"/)?.[1];
    expect(apple).toBeDefined();
    expect(pngInfo(resolve(publicDir, apple!.replace(/^\//, '')))).toMatchObject({
      width: 180,
      height: 180,
      colorType: RGB,
    });

    const favicon = html.match(
      /<link rel="icon" type="image\/png" sizes="32x32" href="([^"]+)"/,
    )?.[1];
    expect(favicon).toBeDefined();
    expect(pngInfo(resolve(publicDir, favicon!.replace(/^\//, '')))).toMatchObject({
      width: 32,
      height: 32,
    });
  });
});
