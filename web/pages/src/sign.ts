import { closeGui, playSound } from '@webgui/client';
import { languageKnown, message, t } from './i18n';
import { setUp } from './kit';
import { Live } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('sign');
  const text = document.getElementById('text') as HTMLInputElement;
  const post = document.getElementById('post') as HTMLButtonElement;
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t!);
  text.placeholder = t('sign.placeholder');

  text.addEventListener('input', () => {
    post.disabled = !text.value.trim();
    document.getElementById('left')!.textContent = String(80 - text.value.length);
  });
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !post.disabled) post.click();
  });
  document.getElementById('cancel')!.addEventListener('click', () => closeGui());

  post.addEventListener('click', () => {
    live.send({ type: 'sign', text: text.value });
    post.disabled = true;
  });

  // The note is on the board once the backend says so; then the window can go.
  let notes = -1;
  live.on('world', (w) => {
    if (notes >= 0 && w.notes.length && w.notes[0].text === text.value.replace(/\s+/g, ' ').trim()) {
      playSound('minecraft:item.book.page_turn');
      closeGui();
    }
    notes = w.notes.length;
  });
  live.on('error', (e: { key: string; params?: Record<string, string | number> }) => {
    document.getElementById('error')!.textContent = message(e);
    post.disabled = false;
  });
  setTimeout(() => text.focus(), 50);
}
