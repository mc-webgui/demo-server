import { closeGui, playSound } from '@webgui/client';
import { languageKnown, message, onLanguage, t } from './i18n';
import './i18n-orbit';
import { Live } from './live';

// The line to the backend opens at once: it also tells the page the player's language.
const live = new Live('transmit');
languageKnown().then(start);

function start(): void {
  const $ = (id: string) => document.getElementById(id)!;
  const win = $('win');
  const fit = () => (win.style.transform = `scale(${Math.min(innerWidth / 960, innerHeight / 540)})`);
  fit();
  addEventListener('resize', fit);

  const text = $('text') as HTMLInputElement;
  const send = $('send') as HTMLButtonElement;
  let shownState: string | null = null;
  const labels = () => {
    $('uplink').textContent = t('console.title') + ' · ' + t('orbit.station');
    $('title').textContent = t('transmit.title');
    $('dest').textContent = t('planet.home');
    $('to').textContent = t('transmit.to');
    text.placeholder = t('transmit.placeholder');
    $('cancel').textContent = t('transmit.cancel');
    send.textContent = t('transmit.send');
    if (shownState) $('state-text').textContent = t(shownState);
  };
  labels();
  onLanguage(labels);

  let busy = false;
  text.addEventListener('input', () => {
    send.disabled = busy || !text.value.trim();
    $('left').textContent = String(80 - text.value.length);
    $('error').textContent = '';
  });
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !send.disabled) send.click();
  });
  $('cancel').addEventListener('click', () => closeGui());

  function state(key: string | null): void {
    shownState = key;
    $('state').hidden = !key;
    if (key) $('state-text').textContent = t(key);
  }

  send.addEventListener('click', () => {
    busy = true;
    send.disabled = true;
    text.disabled = true;
    $('error').textContent = '';
    $('card').classList.add('sending');
    state('transmit.sending');
    playSound('minecraft:block.beacon.activate', { volume: 0.5, pitch: 1.6 });
    live.send({ type: 'transmit', text: text.value });
  });

  live.on('sent', () => {
    // Let the signal reach the ground before saying it has.
    setTimeout(() => {
      $('card').classList.replace('sending', 'sent');
      state('transmit.sent');
      playSound('minecraft:block.note_block.chime', { volume: 0.6, pitch: 1.2 });
    }, 900);
    setTimeout(() => closeGui(), 2600);
  });
  live.on('error', (e: { key: string; params?: Record<string, string | number> }) => {
    busy = false;
    $('card').classList.remove('sending');
    state(null);
    text.disabled = false;
    send.disabled = !text.value.trim();
    $('error').textContent = message(e);
    playSound('minecraft:block.note_block.bass', { volume: 0.5 });
  });
  setTimeout(() => text.focus(), 50);
}
