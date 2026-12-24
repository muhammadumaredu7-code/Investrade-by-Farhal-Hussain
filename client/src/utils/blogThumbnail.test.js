import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getBlogThumbnailType,
  getBlogThumbnailUrl,
  getBlogThumbnailUrls
} from './blogThumbnail.js';

test('converts public Google Drive sharing links into image thumbnail URLs', () => {
  assert.equal(
    getBlogThumbnailUrl('https://drive.google.com/file/d/abc_123-XYZ/view?usp=sharing'),
    'https://lh3.googleusercontent.com/d/abc_123-XYZ'
  );
  assert.equal(
    getBlogThumbnailUrl('https://drive.google.com/open?id=abc_123-XYZ'),
    'https://lh3.googleusercontent.com/d/abc_123-XYZ'
  );
  assert.deepEqual(
    getBlogThumbnailUrls('https://drive.google.com/file/d/abc_123-XYZ/view?usp=sharing'),
    [
      'https://lh3.googleusercontent.com/d/abc_123-XYZ',
      'https://drive.google.com/thumbnail?id=abc_123-XYZ&sz=w1600',
      'https://drive.google.com/uc?export=view&id=abc_123-XYZ'
    ]
  );
  assert.equal(getBlogThumbnailType('https://drive.google.com/file/d/abc_123-XYZ/view'), 'image');
  assert.deepEqual(
    getBlogThumbnailUrls('https://lh3.googleusercontent.com/d/abc_123-XYZ=w1600'),
    [
      'https://lh3.googleusercontent.com/d/abc_123-XYZ',
      'https://drive.google.com/thumbnail?id=abc_123-XYZ&sz=w1600',
      'https://drive.google.com/uc?export=view&id=abc_123-XYZ'
    ]
  );
  assert.equal(
    getBlogThumbnailType('https://lh3.googleusercontent.com/d/abc_123-XYZ=w1600'),
    'image'
  );
});

test('supports image, video, audio, and provider thumbnail URLs', () => {
  assert.equal(getBlogThumbnailType('https://cdn.example.com/thumb.webp'), 'image');
  assert.equal(getBlogThumbnailType('https://cdn.example.com/demo.mp4?token=abc'), 'video');
  assert.equal(getBlogThumbnailType('https://cdn.example.com/audio.mp3'), 'audio');
  assert.equal(getBlogThumbnailType('https://youtu.be/abc_123'), 'image');
  assert.equal(getBlogThumbnailType('https://vimeo.com/123456'), 'embed');
  assert.equal(getBlogThumbnailType('https://www.instagram.com/reel/abc_123/'), 'embed');
  assert.equal(
    getBlogThumbnailUrl('https://youtube.com/watch?v=abc_123'),
    'https://img.youtube.com/vi/abc_123/maxresdefault.jpg'
  );
  assert.equal(
    getBlogThumbnailUrls('https://youtube.com/watch?v=abc_123')[1],
    'https://img.youtube.com/vi/abc_123/hqdefault.jpg'
  );
  assert.equal(
    getBlogThumbnailUrls('https://youtube.com/watch?v=abc_123')[2],
    'https://img.youtube.com/vi/abc_123/sddefault.jpg'
  );
});

test('leaves regular image URLs and unsupported Drive links unchanged', () => {
  const imageUrl = 'https://cdn.example.com/video-thumbnail.jpg';
  const invalidDriveUrl = 'https://drive.google.com/drive/my-drive';

  assert.equal(getBlogThumbnailUrl(imageUrl), imageUrl);
  assert.equal(getBlogThumbnailUrl(invalidDriveUrl), invalidDriveUrl);
  assert.equal(getBlogThumbnailUrl('blob:https://chatgpt.com/123'), 'blob:https://chatgpt.com/123');
  assert.equal(getBlogThumbnailType('blob:https://chatgpt.com/123'), 'unsupported');
  assert.equal(getBlogThumbnailType('https://cdn.example.com/watch?id=abc'), 'link');
});