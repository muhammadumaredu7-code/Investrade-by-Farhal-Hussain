import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getProductVideoEmbedUrl,
  getProductMediaType,
  isDirectProductVideoUrl,
  isSupportedProductVideoUrl
} from './productVideo.js';

test('accepts shareable HTTPS media links from any provider', () => {
  for (const url of [
    'https://youtu.be/abc123',
    'https://www.youtube.com/watch?v=abc123',
    'https://www.instagram.com/reel/abc123/',
    'https://www.facebook.com/watch/?v=123456',
    'https://drive.google.com/file/d/abc123/view',
    'https://vimeo.com/123456',
    'https://media.example.com/watch?id=123'
  ]) {
    assert.equal(isSupportedProductVideoUrl(url), true, url);
  }

  assert.equal(isSupportedProductVideoUrl('http://youtube.com/watch?v=abc123'), false);
  assert.equal(isSupportedProductVideoUrl('blob:https://chatgpt.com/123'), false);
  assert.equal(isSupportedProductVideoUrl('https://user:password@media.example.com/video'), false);
  assert.equal(isSupportedProductVideoUrl(`https://media.example.com/${'a'.repeat(2048)}`), false);
  assert.equal(isSupportedProductVideoUrl('https://youtube.com@untrusted.example/watch?v=abc123'), false);
});

test('converts recognized provider links to embeddable player URLs', () => {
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
  assert.equal(getProductVideoEmbedUrl('https://vimeo.com/123456'), 'https://player.vimeo.com/video/123456');
  assert.equal(getProductVideoEmbedUrl('https://media.example.com/watch?id=123'), '');
  assert.equal(getProductVideoEmbedUrl('https://drive.google.com/'), '');
});

test('recognizes direct video files while ignoring query strings and fragments', () => {
  for (const url of [
    'https://cdn.example.com/video.mp4?token=abc',
    'https://cdn.example.com/video.WEBM#t=3',
    'https://cdn.example.com/live.m3u8'
  ]) {
    assert.equal(isDirectProductVideoUrl(url), true, url);
  }

  assert.equal(isDirectProductVideoUrl('https://vimeo.com/123456'), false);
});

test('classifies supported direct media and provider links for rendering', () => {
  assert.equal(getProductMediaType('https://cdn.example.com/product.webp?token=abc'), 'image');
  assert.equal(getProductMediaType('https://cdn.example.com/demo.mp4?token=abc'), 'video');
  assert.equal(getProductMediaType('https://cdn.example.com/demo.mp3'), 'audio');
  assert.equal(getProductMediaType('https://youtu.be/abc123'), 'embed');
  assert.equal(getProductMediaType('https://drive.google.com/file/d/abc123/view'), 'image');
  assert.equal(getProductMediaType('https://drive.google.com/open?id=abc123'), 'image');
  assert.equal(getProductMediaType('https://lh3.googleusercontent.com/d/abc123=w1600'), 'image');
  assert.equal(getProductMediaType('https://drive.google.com/drive/my-drive'), 'link');
  assert.equal(getProductMediaType('https://media.example.com/watch?id=123'), 'link');
  assert.equal(getProductMediaType('blob:https://chatgpt.com/123'), 'link');
});