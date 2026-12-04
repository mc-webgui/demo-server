import { t } from './i18n';

/** How long ago something happened, in the player's language. */
export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('ago.now');
  if (s < 3600) return t('ago.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('ago.h', { n: Math.floor(s / 3600) });
  return t('ago.d', { n: Math.floor(s / 86400) });
}

/**
 * Types `text` into `el` a few characters at a time, calling `progress` with how far it has got
 * (0 to 1). Returns a function that finishes it at once.
 */
export function typeOut(el: HTMLElement, text: string, progress: (done: number) => void, done: () => void): () => void {
  let i = 0;
  const caret = document.createElement('span');
  caret.className = 'caret';
  const timer = window.setInterval(() => {
    i += 2;
    el.replaceChildren(text.slice(0, i), caret);
    progress(Math.min(1, i / text.length));
    if (i >= text.length) finish();
  }, 24);
  let finished = false;
  function finish(): void {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    el.textContent = text;
    progress(1);
    done();
  }
  return finish;
}
