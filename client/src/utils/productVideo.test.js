import assert from 'node:assert/strict';
import test from 'node:test';

import { getProductVideoEmbedUrl, isSupportedProductVideoUrl } from './productVideo.js';

test('accepts secure links from the supported video providers only', () => {
  for (const url of [
    'https://youtu.be/abc123',
    'https://www.youtube.com/watch?v=abc123',
    'https://www.instagram.com/reel/abc123/',
    'https://www.facebook.com/watch/?v=123456',
    'https://drive.google.com/file/d/abc123/view'
  ]) {
    assert.equal(isSupportedProductVideoUrl(url), true, url);
  }

  assert.equal(isSupportedProductVideoUrl('http://youtube.com/watch?v=abc123'), false);
  assert.equal(isSupportedProductVideoUrl('https://untrusted.example/video'), false);
  assert.equal(isSupportedProductVideoUrl('https://youtube.com@untrusted.example/watch?v=abc123'), false);
});

test('converts supported provider links to embeddable player URLs', () => {
  assert.equal(
    getProductVideoEmbedUrl('https://youtu.be/abc123'),
    'https://www.youtube-nocookie.com/embed/abc123'
  );
  assert.equal(
    getProductVideoEmbedUrl('https://www.instagram.com/reel/abc123/'),
    'https://www.instagram.com/reel/abc123/embed'
  );
  assert.match(
    getProductVideoEmbedUrl('https://www.facebook.com/watch/?v=123456'),
    /^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=/
  );
  assert.equal(
    getProductVideoEmbedUrl('https://drive.google.com/file/d/abc123/view'),
    'https://drive.google.com/file/d/abc123/preview'
  );
  assert.equal(getProductVideoEmbedUrl('https://drive.google.com/'), '');
});