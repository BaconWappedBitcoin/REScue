/**
 * oldRedditSkin (a REScue extra: RES had no skin like it): feeds, search results and comment threads
 * on modern Reddit restyled to look like old Reddit. It is CSS on Reddit's own page, so Reddit's
 * elements stay where they are and every REScue feature keeps working. It only changes the look
 * (constitution: opt-in for anything that changes Reddit's look), so it is off until you switch it
 * on, here or with the "Old Reddit look" row in the REScue menu, and it follows the switch live.
 *
 * The stylesheet (src/model/oldSkin.ts) is keyed on one attribute on <html>. This module sets that
 * attribute only while the page is a feed, search or thread, so profiles, settings and every other
 * page stay as Reddit draws them.
 */
import { defineModule } from '../../core/types';
import {
  oldSkinCss,
  SKIN_ATTR,
  SKIN_VALUE,
  skinApplies,
  type OldSkinOptions,
} from '../../model/oldSkin';
import type { Route } from '../../core/types';
import { removeStyle, setStyle } from './injectedStyle';
import { writeSkinMirror } from './oldSkin/early';
import { SkinMount } from './oldSkin/mount';
import { watchEmptyBoxes } from './oldSkin/emptyBoxes';
import { setFeedTabs } from './oldSkin/sort';
import { holdTop, releaseTop } from './oldSkin/permalinkTop';
import type { FeedKey } from '../../model/oldSkinText';

const FEED_OPTIONS: ReadonlyArray<[string, FeedKey]> = [
  ['tabPopular', 'popular'],
  ['tabNews', 'news'],
];
const applyFeedTabs = (options: Record<string, unknown>): void =>
  setFeedTabs(new Set(FEED_OPTIONS.filter(([o]) => options[o] === true).map(([, k]) => k)));
import type { Ctx } from './oldSkin/shared';

/**
 * Option permalinkTop (off by default): a comment link opens at the top with the post in view, as on
 * old Reddit. Off, Reddit scrolls down to the comment, which is what a reader following a link to
 * one comment (from their profile or inbox) usually wants.
 */
function openAtTop(route: Route, options: Record<string, unknown>): void {
  if (options.permalinkTop === true && route.kind === 'thread' && skinApplies(route))
    holdTop(route.path);
  else releaseTop();
}

export const SKIN_STYLE_ID = 'rescue-old-skin';
export const MODULE_ID = 'oldRedditSkin';

/** Puts the skin attribute on <html> for a route the skin covers and takes it off for any other. */
export function applySkinAttribute(route: Route, doc: Document = document): boolean {
  const on = skinApplies(route);
  const html = doc.documentElement;
  if (on) {
    if (html.getAttribute(SKIN_ATTR) !== SKIN_VALUE) html.setAttribute(SKIN_ATTR, SKIN_VALUE);
  } else html.removeAttribute(SKIN_ATTR);
  return on;
}

let mount: SkinMount | null = null;

/** Starts REScue's own rows while the page is one the skin covers, and stops them anywhere else. */
function syncMount(ctx: Ctx, route: Route): void {
  if (!skinApplies(route)) {
    mount?.stop();
    mount = null;
    return;
  }
  if (!mount) {
    mount = new SkinMount(ctx, route);
    mount.start();
  } else mount.setRoute(route);
}

export const oldRedditSkin = defineModule({
  id: MODULE_ID,
  category: 'appearance',
  title: 'Old Reddit look',
  description:
    'Restyles feeds (home, subreddits, r/popular, r/all), search results and comment threads to look like old Reddit: a left vote column (up arrow, score, down arrow) with the rank number, a small thumbnail, a blue title with its flair and (domain), the tagline “submitted 2 hours ago by user to r/sub” with REScue’s tag and ignore words after it, the flat grey link row (comments, share, save, hide, report), old-style sort tabs, REScue’s subreddit bar as the thin strip at the very top, thread comments with their own arrows, “[–] author 196 points 2 hours ago”, permalink / save / report / reply words and a narrow indent, and the classic colours (a dark version when Reddit is dark). Every one of these is drawn by REScue but acts through Reddit’s own controls: votes press Reddit’s own vote buttons (signed out they say to sign in), save, hide, report, share and reply press Reddit’s own menu rows and buttons, and the vote state shown is what Reddit’s buttons show. A post or comment whose own controls REScue cannot read keeps Reddit’s own look and vote buttons. Profiles, settings and other pages are left alone, and turning this off returns Reddit’s own rows at once. Also in the REScue menu as “Old Reddit look”. Off by default.',
  enabledByDefault: false,
  options: {
    thumbnails: {
      type: 'enum',
      default: 'normal',
      title: 'Thumbnails',
      values: [
        { value: 'none', label: 'None (text rows only)' },
        { value: 'small', label: 'Small (50 pixels)' },
        { value: 'normal', label: 'Normal (70 pixels, like old Reddit)' },
        { value: 'large', label: 'Large (100 pixels)' },
      ],
      description:
        'The picture beside each title. Posts with a large picture or video are shown as a thumbnail too.',
    },
    rankNumbers: {
      type: 'boolean',
      default: true,
      title: 'Rank numbers',
      description: 'Number the rows 1, 2, 3 … on the left, as old Reddit does.',
    },
    hideLeftNav: {
      type: 'boolean',
      default: true,
      title: 'Hide the left navigation',
      description:
        'Removes Reddit’s navigation column on wide screens so the posts use the width (the header, search and REScue’s shortcut bar stay).',
    },
    tabPopular: {
      type: 'boolean',
      default: false,
      title: 'A “popular” tab',
      description:
        'Adds home and popular tabs before the sort tabs on the front page, r/popular and News, so you can switch feeds there.',
    },
    tabNews: {
      type: 'boolean',
      default: false,
      title: 'A “news” tab',
      description: 'Adds a tab for Reddit’s News feed next to home in the same place.',
    },
    hideBanner: {
      type: 'boolean',
      default: true,
      title: 'Hide the subreddit banner',
      description: 'Drops the large banner picture and icon at the top of a subreddit.',
    },
    headerScrollsAway: {
      type: 'boolean',
      default: false,
      title: 'Let the top bars scroll away',
      description:
        'Reddit’s header (search, your profile, the REScue button) and the subreddit strip scroll away with the page, as on old Reddit, instead of staying at the top of the window. Scroll back up to reach them.',
    },
    permalinkTop: {
      type: 'boolean',
      default: false,
      title: 'Open comment links at the top',
      description:
        'A link to one comment opens with the post in view, as on old Reddit, instead of Reddit scrolling down past the post to the comment. Off by default, so a link from your profile or inbox lands on the comment.',
    },
    darkBlack: {
      type: 'boolean',
      default: true,
      title: 'Black background in dark mode',
      description:
        'When Reddit is dark, the old look uses a pure black background (good on OLED screens). Off: the dark grey.',
    },
  },

  init(ctx) {
    writeSkinMirror(ctx.options as OldSkinOptions);
    applyFeedTabs(ctx.options);
    setStyle(SKIN_STYLE_ID, oldSkinCss(ctx.options as OldSkinOptions));
    applySkinAttribute(ctx.route);
    syncMount(ctx as unknown as Ctx, ctx.route);
    openAtTop(ctx.route, ctx.options);
    watchEmptyBoxes(true);
  },

  onItems(batch) {
    mount?.items([...batch.posts, ...batch.comments].map((i) => i.source));
  },

  onRoute(route, ctx) {
    applySkinAttribute(route);
    syncMount(ctx as unknown as Ctx, route);
    openAtTop(route, ctx.options);
  },

  onSettings(ctx) {
    writeSkinMirror(ctx.options as OldSkinOptions);
    applyFeedTabs(ctx.options);
    setStyle(SKIN_STYLE_ID, oldSkinCss(ctx.options as OldSkinOptions));
    applySkinAttribute(ctx.route);
    mount?.settingsChanged();
    syncMount(ctx as unknown as Ctx, ctx.route);
  },

  dispose() {
    releaseTop();
    watchEmptyBoxes(false);
    // Off (or replaced by a newer REScue, which writes it again): no early look on the next load.
    writeSkinMirror(null);
    mount?.stop();
    mount = null;
    document.documentElement.removeAttribute(SKIN_ATTR);
    removeStyle(SKIN_STYLE_ID);
  },
});
