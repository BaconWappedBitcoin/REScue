/**
 * Old Reddit look from the first paint. Modules start only after the page's DOM is ready and the
 * settings are read, about a second after Reddit's first posts are on screen, so the page would
 * show Reddit's own look first. The module therefore keeps a copy of its options in the page's
 * localStorage while it is on (nothing else, and nothing at all while it is off), and the content
 * script reads it at document_start: the skin attribute and stylesheet go on at once, and the
 * stylesheet's veil keeps each post and comment unseen until REScue's rows are on it (or for three
 * seconds at most, see model/oldSkin.ts). Once the module has started, its own stylesheet takes
 * over and this one goes; if the module is off or fails to start, the attribute goes too, so a
 * stale copy can never leave the page skinned without a way back (content.ts).
 *
 * Light or dark is remembered beside the options. At document_start Reddit has not yet said it is
 * dark (its stylesheets are not in, and REScue's Night mode starts with the other modules), so the
 * look would paint its light colours until then: a light flash on every thread opened in dark
 * mode. The early look holds the remembered theme until the modules have started, then the page's
 * own signals decide again and the answer is remembered for the next page.
 */
import { classify } from '../../../core/route';
import { holdTheme, releaseTheme, THEME_ATTR, type ThemeName } from '../../../core/theme';
import { oldSkinCss, SKIN_ATTR, SKIN_VALUE, skinApplies, type OldSkinOptions } from '../../../model/oldSkin';

export const EARLY_SKIN_ID = 'rescue-old-skin-early';
const KEY = 'rescue:oldSkin';
const THEME_KEY = 'rescue:oldSkinTheme';

const isTheme = (v: unknown): v is ThemeName => v === 'light' || v === 'dark';

/** Keep the options for the next page load, or forget them (module off). */
export function writeSkinMirror(options: OldSkinOptions | null): void {
  try {
    if (!options) {
      localStorage.removeItem(KEY);
      localStorage.removeItem(THEME_KEY);
    } else localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    /* storage blocked: the look then comes a moment later, from the module */
  }
}

function readSkinMirror(): OldSkinOptions | null {
  try {
    const raw = localStorage.getItem(KEY);
    const o = raw ? (JSON.parse(raw) as OldSkinOptions) : null;
    return o && typeof o === 'object' && typeof o.thumbnails === 'string' ? o : null;
  } catch {
    return null;
  }
}

/** document_start: put the look on at once, if the skin was on when the page was last seen. */
export function applyEarlySkin(url: string, doc: Document = document): boolean {
  const o = readSkinMirror();
  if (!o || !skinApplies(classify(url))) return false;
  const html = doc.documentElement;
  html.setAttribute(SKIN_ATTR, SKIN_VALUE);
  const style = doc.createElement('style');
  style.id = EARLY_SKIN_ID;
  style.textContent = oldSkinCss(o);
  (doc.head ?? html).appendChild(style);
  const theme = readSkinTheme();
  if (theme) holdTheme(theme, doc);
  return true;
}

function readSkinTheme(): ThemeName | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return isTheme(t) ? t : null;
  } catch {
    return null;
  }
}

/** Remember light or dark for the next page's early look, only while the look is on. */
function rememberSkinTheme(theme: string | null): void {
  if (!isTheme(theme)) return;
  try {
    if (localStorage.getItem(KEY) !== null && localStorage.getItem(THEME_KEY) !== theme)
      localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage blocked */
  }
}

/**
 * After the modules started (Night mode included): let the page's own signals decide light or
 * dark again, and keep remembering what they say (Reddit's own switch, Night mode) for the next
 * page. Returns a function that stops following.
 */
export function followSkinTheme(doc: Document = document): () => void {
  rememberSkinTheme(releaseTheme(doc));
  const html = doc.documentElement;
  const observer = new MutationObserver(() => rememberSkinTheme(html.getAttribute(THEME_ATTR)));
  observer.observe(html, { attributes: true, attributeFilter: [THEME_ATTR] });
  return () => observer.disconnect();
}

/**
 * After the modules started: drop the early stylesheet. If the module did not put its own on
 * (it is off, or the page is not one it covers), take the attribute away too.
 */
export function clearEarlySkin(ownStyleId: string, doc: Document = document): void {
  const early = doc.getElementById(EARLY_SKIN_ID);
  if (!early) return;
  early.remove();
  if (!doc.getElementById(ownStyleId)) doc.documentElement.removeAttribute(SKIN_ATTR);
}
