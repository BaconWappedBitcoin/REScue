/**
 * Old Reddit look: the right sidebar's boxes. The skin draws every sidebar `aside` as a bordered,
 * padded box (oldSkinChrome.ts), so an `aside` that shows nothing, such as Reddit's card around a
 * "Recent posts" box that styleTweaks hides, or a card Reddit left empty, would still be drawn as an
 * empty bar. This marks each sidebar box with nothing visible inside, so the skin hides it.
 *
 * "Visible" is measured on the page: a box shows something when it has text of its own or a child
 * with a size. That covers Reddit's sealed components too, whose insides cannot be read but which
 * take up room when they show anything.
 */
import { C } from '../../../contracts/reddit';

export const EMPTY_BOX_ATTR = 'data-rescue-empty-box';

/** Does `box` show nothing at all (no text of its own, no child with a size)? */
export function showsNothing(box: Element): boolean {
  for (const n of box.childNodes) {
    if (n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim()) return false;
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const r = (n as Element).getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return false;
  }
  return true;
}

/** Mark the sidebar boxes that show nothing (and unmark the rest); returns how many are marked. */
export function markEmptyBoxes(doc: Document): number {
  const boxes = [...doc.querySelectorAll(C.skin.sidebarBox)];
  // Unmark first: a hidden box has no size inside, so it must be measured as it would be drawn.
  for (const b of boxes) b.removeAttribute(EMPTY_BOX_ATTR);
  // A narrow window hides the whole sidebar: then nothing in it has a size, and nothing is marked.
  const side = doc.querySelector(C.rightSidebar)?.getBoundingClientRect();
  if (!side || side.width === 0 || side.height === 0) return 0;
  const empty = boxes.filter(showsNothing);
  for (const b of empty) b.setAttribute(EMPTY_BOX_ATTR, '');
  return empty.length;
}

let watcher: MutationObserver | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** One pass shortly after a burst of changes (page elements, or the window's size). */
function soon(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    markEmptyBoxes(document);
  }, 150);
}

/**
 * Keep the marks current while the skin is on: Reddit fills its sidebar after the page loads and
 * again on every page change, and REScue's own stylesheets (e.g. "Hide recent posts") change what
 * shows. Both are changes to the page's elements; a burst of them is one pass.
 */
export function watchEmptyBoxes(on: boolean): void {
  watcher?.disconnect();
  watcher = null;
  window.removeEventListener('resize', soon);
  if (timer) clearTimeout(timer);
  timer = null;
  if (!on) {
    for (const b of document.querySelectorAll(`[${EMPTY_BOX_ATTR}]`))
      b.removeAttribute(EMPTY_BOX_ATTR);
    return;
  }
  markEmptyBoxes(document);
  watcher = new MutationObserver(soon);
  // Elements and text only: the marks themselves (attributes) do not start another pass.
  watcher.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  window.addEventListener('resize', soon);
}
