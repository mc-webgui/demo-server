/**
 * Scales a page laid out at a fixed size to fill the window, for pages on screens in the world:
 * a screen's page is as many pixels as its size times its resolution, and the layout should not
 * care which.
 */
export function fitScreen(selector: string, width: number, height: number): void {
  const el = document.querySelector<HTMLElement>(selector)!;
  const fit = () => {
    el.style.transform = `scale(${Math.min(innerWidth / width, innerHeight / height)})`;
  };
  fit();
  addEventListener('resize', fit);
}
