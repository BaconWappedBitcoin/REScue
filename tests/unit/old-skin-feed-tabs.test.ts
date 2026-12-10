import { describe, expect, it } from 'vitest';
import { classify } from '../../src/core/route';
import { feedTabs } from '../../src/model/oldSkinText';
import { skinApplies } from '../../src/model/oldSkinBase';
import { oldSkinCss } from '../../src/model/oldSkin';
import { SortTabs, setFeedTabs } from '../../src/modules/appearance/oldSkin/sort';
import { resetShowAll } from '../../src/modules/appearance/oldSkin/showAll';
import { HEADER_BUTTON_ID } from '../../src/modules/appearance/headerButton';

const tabs = (url: string, shown: string[]) =>
  feedTabs(classify(url), new Set(shown as never)).map((t) => (t.active ? `[${t.key}]` : t.key));

describe('old look feed tabs', () => {
  it('shows nothing until a feed tab is turned on', () => {
    expect(tabs('https://www.reddit.com/', [])).toEqual([]);
  });
  it('lists home and the chosen feeds, marking the current one', () => {
    expect(tabs('https://www.reddit.com/', ['popular', 'news'])).toEqual([
      '[home]',
      'popular',
      'news',
    ]);
    expect(tabs('https://www.reddit.com/r/popular/', ['popular'])).toEqual(['home', '[popular]']);
    expect(tabs('https://www.reddit.com/news/', ['news'])).toEqual(['home', '[news]']);
  });
  it('stays off subreddits and threads', () => {
    expect(tabs('https://www.reddit.com/r/pics/', ['popular'])).toEqual([]);
    expect(tabs('https://www.reddit.com/r/pics/comments/abc/x/', ['popular'])).toEqual([]);
  });
  it('gives the home feed real sort links when Reddit draws no sort dropdown; only News greys them', () => {
    const row = (url: string) => {
      document.body.innerHTML = '<div id="main-content"><div></div></div>';
      setFeedTabs(new Set(['popular', 'news']));
      const s = new SortTabs();
      s.sync(classify(url));
      const out = [...document.querySelectorAll('.rescue-otabs > *')].map(
        (e) =>
          `${e.tagName.toLowerCase()}:${e.textContent}${e.classList.contains('rescue-oon') ? '*' : ''}${e.classList.contains('rescue-ooff') ? '~' : ''}`,
      );
      s.clear();
      resetShowAll();
      setFeedTabs(new Set());
      return out;
    };
    expect(row('https://www.reddit.com/')).toEqual([
      'a:home*',
      'a:popular',
      'a:news',
      'span:',
      'a:best*',
      'a:hot',
      'a:new',
      'a:rising',
      'a:controversial',
      'a:top',
      'button:show images',
    ]);
    expect(document.querySelector('.rescue-ooff')).toBeNull();
    expect(row('https://www.reddit.com/news/').filter((t) => t.endsWith('~'))).toEqual([
      'span:best~',
      'span:hot~',
      'span:new~',
      'span:rising~',
      'span:controversial~',
      'span:top~',
    ]);
  });
  it('draws every tab, the "show images" button included, as the same square box', () => {
    const css = oldSkinCss({
      thumbnails: 'normal',
      rankNumbers: true,
      hideLeftNav: true,
      hideBanner: true,
    });
    const tab = css.split('\n').find((l) => /\.rescue-otab \{/.test(l)) ?? '';
    for (const decl of [
      'appearance: none',
      'border-radius: 0',
      'height: auto',
      'min-height: 0',
      'font: inherit',
      'line-height: inherit',
      'margin: 0 0 -1px',
    ])
      expect(tab).toContain(decl);
    expect(css).not.toMatch(/\.rescue-oshowall \{[^}]*font:/);
  });
  it('draws the header REScue button as a plain link, not an outlined pill', () => {
    const css = oldSkinCss({
      thumbnails: 'normal',
      rankNumbers: true,
      hideLeftNav: true,
      hideBanner: true,
    });
    const rule = css.split('\n').find((l) => l.includes(`#${HEADER_BUTTON_ID} {`)) ?? '';
    expect(rule).toMatch(/^html\[data-rescue-skin="old"\] /);
    for (const decl of [
      'appearance: none',
      'border: 0',
      'border-radius: 0',
      'background: none',
      'height: auto',
      'min-height: 0',
      'color: var(--os-link)',
      'opacity: 1',
      'text-transform: none',
    ])
      expect(rule).toContain(decl);
  });
  it('skins the News feed like the other listings', () => {
    expect(skinApplies(classify('https://www.reddit.com/news/'))).toBe(true);
    expect(skinApplies(classify('https://www.reddit.com/settings/'))).toBe(false);
  });
});
