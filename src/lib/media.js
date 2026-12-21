const path = require('path');
const fs = require('fs');

const MEDIA_DIR = process.env.MEDIA_DIR || path.join(__dirname, '..', '..', 'media');

const BRAND_FILES = {
  Amazon: 'amazon',
  Apple: 'apple',
  Meta: 'meta',
  Instagram: 'instagram',
  Facebook: 'facebook',
  Youtube: 'youtube',
  'T-Mobile': 't-mobile',
  'Cash App': 'cashapp',
  Tiktok: 'tiktok',
};

function publicOrigin() {
  return (
    process.env.PUBLIC_ORIGIN ||
    `http://localhost:${process.env.PORT || 3001}`
  ).replace(/\/$/, '');
}

function logoFile(key) {
  if (!key) return null;
  const file = path.join(MEDIA_DIR, 'logos', `${key}.png`);
  return fs.existsSync(file) ? file : null;
}

function brandFile(id) {
  const key = BRAND_FILES[id] || String(id || '').toLowerCase().replace(/\s+/g, '-');
  const file = path.join(MEDIA_DIR, 'brands', `${key}.png`);
  return fs.existsSync(file) ? file : null;
}

function logoUrl(key) {
  if (!logoFile(key)) return null;
  return `${publicOrigin()}/media/logos/${encodeURIComponent(key)}.png`;
}

function brandLogoUrl(id) {
  if (!brandFile(id)) return null;
  const key = BRAND_FILES[id] || String(id || '').toLowerCase().replace(/\s+/g, '-');
  return `${publicOrigin()}/media/brands/${encodeURIComponent(key)}.png`;
}

function relativeLogoUrl(key) {
  if (!logoFile(key)) return null;
  return `/media/logos/${encodeURIComponent(key)}.png`;
}

module.exports = {
  MEDIA_DIR,
  BRAND_FILES,
  logoUrl,
  brandLogoUrl,
  relativeLogoUrl,
  publicOrigin,
};
