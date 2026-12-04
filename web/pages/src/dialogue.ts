import { closeGui, entityStore } from '@webgui/client';
import './dialogue.css';
import { h, tex } from './kit';

export interface Choice {
  text: string;
  /** What happens: the id of another line, or a function returning one; nothing closes the window. */
  then: string | (() => string | void);
}

export interface Line {
  text: string;
  choices: Choice[];
}

/** A conversation with someone in the world, typed out line by line. */
export class Dialogue {
  private typing = 0;
  private readonly textEl: HTMLElement;
  private readonly choicesEl: HTMLElement;

  readonly lines: Record<string, Line>;

  /**
   * `profession` draws a villager's face; `skin` instead draws a player's, from one of the game's
   * skin textures such as `entity/player/slim/ari`, for people who are not villagers.
   */
  constructor(lines: Record<string, Line>,
    options: { name: string; role: string; profession?: string; skin?: string; side?: HTMLElement }) {
    this.lines = lines;
    const canvas = options.skin ? h('canvas', { width: 8, height: 8, class: 'player' }) : h('canvas', { width: 8, height: 10 });
    this.textEl = h('div', { class: 'mc text' });
    this.choicesEl = h('div', { class: 'choices' });
    const name = h('span', { class: 'mc x2 c-gold' }, options.name);
    document.body.append(
      h('div', { class: 'fade' }),
      h('div', { class: 'dialog' + (options.side ? ' wide' : '') },
        h('div', { class: 'portrait' }, h('div', { class: 'mc-tooltip frame' }, canvas)),
        h('div', { class: 'mc-tooltip talk' },
          h('div', { class: 'name' }, name, h('span', { class: 'mc c-gray' }, options.role)),
          this.textEl, this.choicesEl),
        options.side ? h('div', { class: 'mc-tooltip side' }, options.side) : null),
    );
    if (options.skin) drawPlayerFace(canvas, options.skin);
    else drawFace(canvas, options.profession ?? 'none');
    // The villager that was clicked, when one opened the page: its own name wins.
    const showName = () => {
      const clean = entityStore.get()?.name?.replace(/"/g, '');
      if (clean && !/^(villager|mannequin)$/i.test(clean)) name.textContent = clean;
    };
    showName();
    entityStore.subscribe(showName);
    addEventListener('keydown', (e) => {
      this.choicesEl.querySelectorAll<HTMLButtonElement>('.choice')[Number(e.key) - 1]?.click();
    });
  }

  /** The line on screen now, once it has been typed out. */
  current: string | null = null;

  say(id: string | void): void {
    if (!id) {
      closeGui();
      return;
    }
    const line = this.lines[id];
    clearInterval(this.typing);
    this.current = null;
    this.choicesEl.replaceChildren();
    let i = 0;
    const done = () => {
      this.textEl.textContent = line.text;
      this.current = id;
      this.renderChoices(line, true);
    };
    this.typing = window.setInterval(() => {
      i += 2;
      this.textEl.replaceChildren(line.text.slice(0, i), h('span', { class: 'caret' }));
      if (i >= line.text.length) {
        clearInterval(this.typing);
        done();
      }
    }, 22);
  }

  /** Redraws the choices of the line on screen, for choices that change with live data. */
  refresh(): void {
    if (this.current) this.renderChoices(this.lines[this.current], false);
  }

  private renderChoices(line: Line, animate: boolean): void {
    this.choicesEl.replaceChildren(...line.choices.map((choice, n) =>
      h('button', {
        class: 'mc-button mc choice',
        style: animate ? { animationDelay: `${n * 0.06}s` } : { animation: 'none', opacity: '1' },
        onclick: () => {
          const next = typeof choice.then === 'function' ? choice.then() : choice.then;
          // Staying on the same line keeps it as it is rather than typing it out again.
          if (next && next === this.current) this.refresh();
          else this.say(next);
        },
      }, h('span', { class: 'k' }, `[${n + 1}]`), h('span', { class: 't' }, choice.text))));
  }
}

/** A player's face from a skin texture: the head's front, with the hat layer over it. */
async function drawPlayerFace(canvas: HTMLCanvasElement, skin: string): Promise<void> {
  const url = tex(skin);
  if (!url) return;
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => {});
  if (!img.naturalWidth) return;
  const g = canvas.getContext('2d')!;
  const scale = img.naturalWidth / 64;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 8 * scale, 8 * scale, 8 * scale, 8 * scale, 0, 0, 8, 8);
  g.drawImage(img, 40 * scale, 8 * scale, 8 * scale, 8 * scale, 0, 0, 8, 8);
}

/** A villager's face from the game's own textures: skin, plains outfit, nose and the profession's hat. */
async function drawFace(canvas: HTMLCanvasElement, profession: string): Promise<void> {
  const g = canvas.getContext('2d')!;
  const layers: [string, number, number, number, number, number, number][] = [
    ['entity/villager/villager', 8, 8, 8, 10, 0, 0],
    ['entity/villager/type/plains', 8, 8, 8, 10, 0, 0],
    ['entity/villager/villager', 26, 2, 2, 4, 3, 6],
    [`entity/villager/profession/${profession}`, 8, 8, 8, 10, 0, 0],
    [`entity/villager/profession/${profession}`, 40, 8, 8, 2, 0, 0],
  ];
  for (const [path, sx, sy, w, hh, dx, dy] of layers) {
    const url = tex(path);
    if (!url) continue;
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {});
    if (img.naturalWidth) g.drawImage(img, sx, sy, w, hh, dx, dy, w, hh);
  }
}
