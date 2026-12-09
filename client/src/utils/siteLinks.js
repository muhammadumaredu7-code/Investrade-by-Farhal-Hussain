const INTERNAL_DESTINATIONS = {
  home: '/home',
  'about us': '/about',
  about: '/about',
  'about investrade': '/about',
  'read more': '/about',
  'our dream approach': '/dream',
  dream: '/dream',
  'account opening': '/account-opening',
  'open account': '/account-opening',
  'account management': '/account-management',
  'psx registration': '/psx-registration',
  'vip groups': '/vip-groups',
  'premium performance': '/community',
  community: '/community',
  'discussion group': '/community',
  'forex | crypto | commodities': '/community',
  'psx group': '/community',
  products: '/products',
  academy: '/academy',
  'join academy': '/academy',
  'connect trading bot': '/dashboard/products',
  training: '/academy',
  trainings: '/academy',
  courses: '/academy',
  'market data': '/market-watch',
  'market watch': '/market-watch',
  blog: '/blogs',
  blogs: '/blogs',
  'our blogs': '/blogs',
  'write blog': '/blogs',
  reviews: '/reviews',
  'privacy policy': '/privacy-policy',
  'terms of service': '/terms',
  'terms and conditions': '/terms',
  'risk disclosure': '/risk-disclosure'
};

export const resolveSiteHref = (href, label) => {
  if (typeof href === 'string') {
    const trimmedHref = href.trim();
    if (trimmedHref.startsWith('/') && !trimmedHref.startsWith('//')) return trimmedHref;
    if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmedHref)) return trimmedHref;
  }

  const normalizedLabel = String(label || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return INTERNAL_DESTINATIONS[normalizedLabel] || '';
};
