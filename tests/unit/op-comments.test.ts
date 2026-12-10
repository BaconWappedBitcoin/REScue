import { describe, expect, it } from 'vitest';
import { PARSERS } from '../../src/core/redditJsonParse';
import { opCommentsOf } from '../../src/modules/listings/opComments';

const comment = (name: string, author: string, body: string, replies: unknown = '') => ({
  kind: 't1',
  data: {
    name,
    author,
    body,
    score: 3,
    created_utc: 1_700_000_000,
    parent_id: 't3_p1',
    replies,
  },
});

const thread = (children: unknown[]) => [
  {
    kind: 'Listing',
    data: {
      children: [{ kind: 't3', data: { name: 't3_p1', author: 'poster', num_comments: 3 } }],
    },
  },
  { kind: 'Listing', data: { children } },
];

describe('thread JSON: every comment, replies included', () => {
  it('lists comments at every depth in page order, with their authors', () => {
    const raw = thread([
      comment('t1_a', 'someone', 'question?', {
        kind: 'Listing',
        data: { children: [comment('t1_b', 'poster', 'answer')] },
      }),
      comment('t1_c', 'poster', 'edit: thanks'),
    ]);
    const res = PARSERS.comments(raw);
    expect(res?.postAuthor).toBe('poster');
    expect(res?.comments.map((c) => c.id)).toEqual(['t1_a', 't1_c']);
    expect(res?.all.map((r) => [r.id, r.depth])).toEqual([
      ['t1_a', 0],
      ['t1_b', 1],
      ['t1_c', 0],
    ]);
    expect(opCommentsOf(res!.all, res!.postAuthor).map((r) => r.id)).toEqual(['t1_b', 't1_c']);
  });

  it('finds nothing for a deleted author', () => {
    const res = PARSERS.comments(thread([comment('t1_a', '[deleted]', 'x')]));
    expect(opCommentsOf(res!.all, null)).toEqual([]);
  });
});
