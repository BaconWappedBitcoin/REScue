/**
 * opComments: what the poster (OP) wrote in their own thread, read from the feed without opening it.
 * An "OP comments" word on each post of a listing opens a small panel under the post with OP's
 * comments (their replies too, newest settings in the options). With the option "Show them under a
 * previewed picture or video", the panel also opens by itself while the post's media is shown full
 * size in the feed ("show image" in the Old Reddit look) and closes again when the media does.
 *
 * Reads one same-origin thread JSON per post you ask for (redditJson.ts: GET only, one request a
 * second, cached, paused when Reddit refuses). Bodies are drawn by REScue's own Markdown preview
 * (plain DOM nodes, never HTML from Reddit). Off by default.
 */
import { h } from '../../core/dom';
import { jsonFor, type ThreadReply } from '../../core/redditJson';
import { defineModule, type ModuleContext } from '../../core/types';
import { PREVIEW_CSS, renderMarkdown } from '../../model/markdownPreview';
import { EXPANDED } from '../../model/oldSkinFeed';
import { agoText } from '../../model/oldSkinText';
import type { Post } from '../../model/types';
import { removeStyle, setStyle } from '../appearance/injectedStyle';
import { linkButton, onClick } from '../comments/commentUi';

const MODULE_ID = 'opComments';
const STYLE_ID = 'rescue-op-comments-style';
/** Comments asked of Reddit per thread, and how deep: enough to find OP's replies in a busy thread. */
const FETCH_LIMIT = 200;
const FETCH_DEPTH = 8;

interface Entry {
  post: Post;
  btn: HTMLButtonElement;
  panel: HTMLElement | null;
  /** The panel was opened by the media preview (so closing the media closes it), not by the word. */
  auto: boolean;
  seq: number;
}

interface State {
  ctx: ModuleContext;
  entries: Map<Element, Entry>;
  observer: MutationObserver | null;
}

let state: State | null = null;

const optNumber = (ctx: ModuleContext, key: string, fallback: number): number => {
  const v = ctx.options[key];
  return typeof v === 'number' && isFinite(v) ? v : fallback;
};

const CSS = [
  PREVIEW_CSS,
  '.rescue-opc{box-sizing:border-box;margin:4px 0 8px;padding:6px 10px;border-left:3px solid var(--rescue-accent,#336699);background:var(--rescue-surface,transparent);color:var(--rescue-fg,inherit);font:13px/1.4 system-ui,sans-serif}',
  '.rescue-opc-head{font-size:11px;color:var(--rescue-meta,#666);margin-bottom:4px}',
  '.rescue-opc-item{margin:0 0 8px}',
  '.rescue-opc-meta{font-size:11px;color:var(--rescue-meta,#666)}',
  '.rescue-opc-meta a{color:var(--rescue-accent,#336699)}',
].join('\n');

/** OP's own comments in a thread, in page order. */
export function opCommentsOf(all: readonly ThreadReply[], author: string | null): ThreadReply[] {
  if (!author) return [];
  return all.filter((r) => r.author === author && r.body !== null && r.body !== '');
}

function permalinkOf(post: Post, reply: ThreadReply): string {
  const base = post.permalink.endsWith('/') ? post.permalink : `${post.permalink}/`;
  return `${base}${reply.id.replace(/^t1_/, '')}/`;
}

function line(text: string): HTMLElement {
  return h('div', { class: 'rescue-opc-head' }, text);
}

function render(
  post: Post,
  author: string,
  replies: readonly ThreadReply[],
  max: number,
): HTMLElement {
  const box = h('div', { class: 'rescue-opc' });
  const shown = replies.slice(0, max);
  box.append(
    line(
      `OP (u/${author}) wrote ${replies.length} comment${replies.length === 1 ? '' : 's'} in this thread` +
        (replies.length > shown.length ? `; the first ${shown.length} are shown` : ''),
    ),
  );
  for (const r of shown) {
    const when = r.created ? agoText(new Date(r.created)) : '';
    const meta = h('div', { class: 'rescue-opc-meta' });
    meta.append(
      [r.score === null ? '' : `${r.score} points`, when].filter(Boolean).join(' · ') + ' ',
    );
    const link = h('a', {
      href: permalinkOf(post, r),
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    link.textContent = 'in thread';
    meta.append(link);
    const body = h('div', { class: 'rescue-md' });
    body.append(renderMarkdown(r.body ?? ''));
    box.append(h('div', { class: 'rescue-opc-item' }, meta, body));
  }
  return box;
}

function close(e: Entry): void {
  e.seq++; // a read still on its way is ignored when it comes back
  e.panel?.remove();
  e.panel = null;
  e.auto = false;
  e.btn.setAttribute('aria-expanded', 'false');
  e.btn.textContent = 'OP comments';
}

async function open(s: State, e: Entry, auto: boolean): Promise<void> {
  if (e.panel) return;
  const seq = ++e.seq;
  e.auto = auto;
  e.btn.setAttribute('aria-expanded', 'true');
  e.btn.textContent = 'hide OP comments';
  const panel = h('div', { class: 'rescue-opc' }, line('Loading what OP wrote…'));
  e.panel = panel;
  e.post.source.after(panel);
  const get = jsonFor(s.ctx.notices, MODULE_ID);
  const res = await get('comments', { id: e.post.id, limit: FETCH_LIMIT, depth: FETCH_DEPTH });
  if (seq !== e.seq || e.panel !== panel) return; // closed (or the post redrawn) meanwhile
  if (!res.ok) {
    panel.replaceChildren(line(`REScue could not read this thread: ${res.message}`));
    return;
  }
  const author = res.data.postAuthor ?? e.post.author;
  const ops = opCommentsOf(res.data.all, author);
  if (!author || !ops.length) {
    panel.replaceChildren(line('OP has not commented in this thread (yet).'));
    return;
  }
  const done = render(e.post, author, ops, optNumber(s.ctx, 'maxComments', 5));
  panel.replaceWith(done);
  e.panel = done;
}

/** The media of a post was shown or hidden in the feed (the Old Reddit look sets EXPANDED). */
function onMediaChange(s: State, host: Element): void {
  const e = s.entries.get(host);
  if (!e || s.ctx.options.withMedia === false) return;
  if (host.hasAttribute(EXPANDED)) void open(s, e, true);
  else if (e.auto) close(e);
}

function startWatching(s: State): void {
  s.observer?.disconnect();
  s.observer = new MutationObserver((records) => {
    for (const r of records) if (r.target instanceof Element) onMediaChange(s, r.target);
  });
  s.observer.observe(document.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: [EXPANDED],
  });
}

export const opComments = defineModule({
  id: MODULE_ID,
  category: 'listings',
  title: 'OP comments in the feed',
  description:
    'Adds an “OP comments” word to each post in a listing. It opens a small panel under the post with what the poster wrote in their own thread, so you can read their explanation without opening it. Optionally the panel also opens by itself under a post’s picture or video when you show it full size in the feed (the Old Reddit look’s “show image”). It reads one thread from Reddit for each post you open. Off by default.',
  enabledByDefault: false,
  options: {
    withMedia: {
      type: 'boolean',
      default: true,
      title: 'Show them under a previewed picture or video',
      description:
        'When a post’s media is shown full size in the feed, OP’s comments open under it too, and close when the media is hidden again.',
    },
    maxComments: {
      type: 'number',
      default: 5,
      min: 1,
      max: 50,
      title: 'Most OP comments shown per post',
      description:
        'The rest are a click away in the thread (each comment has an “in thread” link).',
    },
  },

  init(ctx) {
    setStyle(STYLE_ID, CSS);
    const s: State = { ctx, entries: new Map(), observer: null };
    state = s;
    startWatching(s);
  },

  onItems(batch, ctx) {
    const s = state;
    if (!s) return;
    s.ctx = ctx;
    if (ctx.route.kind === 'thread') return; // in a thread the comments are the page
    for (const p of batch.posts) {
      const known = s.entries.get(p.source);
      if (known) {
        known.post = p;
        continue;
      }
      if (p.commentCount === 0) continue;
      const btn = linkButton(
        'rescue-op-comments',
        'OP comments',
        'Read what the poster wrote in this thread',
      );
      btn.setAttribute('aria-expanded', 'false');
      const e: Entry = { post: p, btn, panel: null, auto: false, seq: 0 };
      onClick(btn, () => {
        if (e.panel) close(e);
        else void open(s, e, false);
      });
      s.entries.set(p.source, e);
      ctx.ui.decorate(p, 'tagline', btn);
      // The media may already be shown when the post is drawn (“show images” turns it on at once).
      if (p.source.hasAttribute(EXPANDED)) onMediaChange(s, p.source);
    }
  },

  onRoute(_route, ctx) {
    const s = state;
    if (!s) return;
    s.ctx = ctx;
    for (const e of s.entries.values()) close(e);
    s.entries.clear();
  },

  dispose() {
    const s = state;
    state = null;
    if (!s) return;
    s.observer?.disconnect();
    for (const e of s.entries.values()) {
      close(e);
      e.btn.remove();
    }
    s.entries.clear();
    removeStyle(STYLE_ID);
  },
});
