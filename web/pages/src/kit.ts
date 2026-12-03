import { gameAsset, isInMod, loadGameFont } from '@webgui/client';
import './kit.css';
import { lang, t } from './i18n';

/**
 * The game's own look for the demo pages: its font, its sprites and item icons, all taken from
 * the player's game through WebGUI, so they match their version and resource packs.
 */
export const inMod = isInMod();

export function tex(path: string): string {
  const id = 'minecraft:textures/' + path + (path.endsWith('.png') ? '' : '.png');
  return gameAsset(id) ?? '';
}

export function item(id: string): string {
  const name = id.replace(/^minecraft:/, '');
  return tex('item/' + name);
}

export function sprite(name: string): string {
  return tex('gui/sprites/' + name);
}

const SPRITES: Record<string, string> = {
  button: 'widget/button',
  'button-hover': 'widget/button_highlighted',
  'button-off': 'widget/button_disabled',
  'tip-bg': 'tooltip/background',
  'tip-frame': 'tooltip/frame',
  popup: 'popup/background',
  slot: 'container/slot',
  field: 'widget/text_field',
  'field-hl': 'widget/text_field_highlighted',
  toast: 'toast/advancement',
};

/**
 * Sets the page up: the game font, the sprites as CSS variables and, for a page on the player's
 * own screen, a whole-number zoom that makes the layout about `width` GUI pixels wide.
 */
export function setUp(options: { zoomTo?: number } = {}): void {
  document.documentElement.lang = lang();
  loadGameFont().catch(() => {});
  const root = document.documentElement.style;
  for (const [key, path] of Object.entries(SPRITES)) {
    const url = sprite(path);
    if (url) root.setProperty('--s-' + key, `url("${url}")`);
  }
  // One sprite stands for all: if the game has no file for it, it has none for the rest.
  const probe = sprite(SPRITES.button);
  if (probe) {
    const img = new Image();
    img.onerror = () => document.documentElement.classList.add('no-sprites');
    img.src = probe;
  }
  if (!inMod) document.documentElement.classList.add('dev');
  if (options.zoomTo) {
    const width = options.zoomTo;
    const fit = () => {
      const zoom = Math.max(1, Math.round(Math.min(innerWidth / width, innerHeight / (width * 9 / 16))));
      root.setProperty('zoom', String(zoom));
    };
    fit();
    addEventListener('resize', fit);
  }
}

/** A player's face from one of the game's default skins, picked by name so it stays the same. */
export function face(el: HTMLElement, name: string, size: number): void {
  const skins = ['steve', 'alex', 'ari', 'efe', 'kai', 'makena', 'noor', 'sunny', 'zuri'];
  const index = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % skins.length;
  const url = tex('entity/player/wide/' + skins[index]);
  if (!url) return;
  el.style.backgroundImage = `url("${url}"), url("${url}")`;
  el.style.backgroundSize = `${size * 8}px ${size * 8}px`;
  el.style.backgroundPosition = `${-size * 5}px ${-size}px, ${-size}px ${-size}px`;
  el.style.width = el.style.height = size + 'px';
  el.style.imageRendering = 'pixelated';
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null && value !== false) el.setAttribute(key, String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
  return el;
}

export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('ago.now');
  if (s < 3600) return t('ago.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('ago.h', { n: Math.floor(s / 3600) });
  return t('ago.d', { n: Math.floor(s / 86400) });
}

export function clock(millis: number): string {
  const s = Math.round(millis / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
