import { HttpErrorResponse } from '@angular/common/http';
import { axisTop, charCount, kindOf, loadError, toPage } from './format';

describe('format helpers', () => {
  it('tells stories, short posts and replies apart', () => {
    expect(kindOf({ title: 'T', replyToId: null })).toBe('story');
    expect(kindOf({ title: '', replyToId: null })).toBe('short');
    expect(kindOf({ title: '', replyToId: 'p' })).toBe('reply');
  });

  it('counts characters like the API', () => {
    expect(charCount('  привет 👋 ')).toBe(8);
  });

  it('reads the page number from the URL', () => {
    expect([undefined, '3', '0', '-1', '1.5', 'x'].map(toPage)).toEqual([1, 3, 1, 1, 1, 1]);
  });

  it('picks a round axis limit whose half is whole', () => {
    expect([0, 2, 3, 5, 11, 41, 100].map(axisTop)).toEqual([2, 2, 4, 10, 20, 100, 100]);
  });

  it('shows the API message of a wrapped error', () => {
    const http = new HttpErrorResponse({ status: 404, error: { error: 'not found' } });
    expect(loadError(new Error('wrapped', { cause: http }))).toBe('not found');
    expect(loadError(undefined)).toBe('Could not load the data');
  });
});
