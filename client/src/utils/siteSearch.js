const omittedSearchFields = new Set([
  '_id',
  'id',
  'slug',
  'href',
  'url',
  'mediaurl',
  'videourl',
  'thumbnail',
  'image',
  'avatar',
  'profileimage',
  'coverimage',
  'comments',
  'likes',
  'email',
  'userid',
  'token',
  'password'
]);

const collectSearchableText = (value, fieldName = '') => {
  const normalizedFieldName = fieldName.replace(/[_-]/g, '').toLowerCase();
  if (omittedSearchFields.has(normalizedFieldName)) return [];
  if (typeof value === 'string') {
    return /^https?:\/\//i.test(value) ? [] : [value];
  }
  if (typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap((item) => collectSearchableText(item));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => collectSearchableText(item, key));
  }
  return [];
};

export const normalizeSearchText = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/<[^>]*>/g, ' ')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ');

export const buildSiteSearchIndex = ({
  navigation = [],
  siteContent = {},
  products = [],
  academyCourses = [],
  vipMarkets = []
} = {}) => {
  const items = [];
  const seen = new Set();

  const addItem = ({ type, title, path, description = '', searchText = '' }) => {
    if (!title || !path?.startsWith('/')) return;
    const key = type === 'Page' ? `${type}:${path}` : `${type}:${path}:${title}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      id: key,
      type,
      title: String(title),
      path,
      description: String(description || ''),
      searchableText: normalizeSearchText(`${title} ${description} ${searchText}`)
    });
  };

  const pages = [
    {
      title: 'Home',
      path: '/home',
      description: 'Explore Investrade services, markets, and trading resources.',
      content: [siteContent.heroData, siteContent.aboutSection]
    },
    {
      title: 'About Investrade',
      path: '/about',
      description: 'Our story, mission, and approach to financial markets.',
      content: [siteContent.aboutPage, siteContent.aboutSection]
    },
    {
      title: 'Our DREAM Approach',
      path: '/dream',
      description: 'Discipline, Routine, Education, Action, and Mentality.',
      content: 'DREAM trading philosophy lessons discipline routine education action mentality'
    },
    {
      title: 'Account Opening',
      path: '/account-opening',
      description: 'Open a trading account and explore broker registration options.',
      content: siteContent.accountOpeningPage
    },
    {
      title: 'Account Management',
      path: '/account-management',
      description: 'Forex account management service and client information.',
      content: siteContent.accountManagementPage
    },
    {
      title: 'PSX Registration',
      path: '/psx-registration',
      description: 'Register for Pakistan Stock Exchange trading.',
      content: siteContent.accountOpeningPage
    },
    {
      title: 'VIP Groups',
      path: '/vip-groups',
      description: 'Explore premium Forex, crypto, and market signal groups.',
      content: vipMarkets
    },
    {
      title: 'Products',
      path: '/products',
      description: 'Browse Investrade trading tools, products, and signal services.',
      content: products
    },
    {
      title: 'Academy',
      path: '/academy',
      description: 'Browse trading courses, lessons, and learning resources.',
      content: academyCourses
    },
    {
      title: 'Market Data',
      path: '/market-watch',
      description: 'Explore Forex, indices, commodities, and crypto market data.',
      content: 'Forex EUR USD GBP USD JPY gold XAUUSD Bitcoin BTC Nasdaq S&P indices commodities crypto'
    },
    {
      title: 'Community',
      path: '/community',
      description: 'Explore community posts and trading discussions.',
      content: siteContent.communityPage
    },
    {
      title: 'Blogs',
      path: '/blogs',
      description: 'Read trading, Forex, crypto, and market analysis articles.',
      content: siteContent.blogs
    },
    {
      title: 'Reviews',
      path: '/reviews',
      description: 'Read client reviews and experiences.',
      content: siteContent.reviewsData
    }
  ];

  pages.forEach(({ title, path, description, content }) => {
    addItem({
      type: 'Page',
      title,
      path,
      description,
      searchText: collectSearchableText(content).join(' ')
    });
  });

  navigation.forEach((entry) => {
    if (entry.type === 'link' && entry.href?.startsWith('/')) {
      addItem({
        type: 'Page',
        title: entry.name,
        path: entry.href,
        description: entry.name
      });
    }
    if (Array.isArray(entry.items)) {
      entry.items.forEach((child) => {
        if (!child.href?.startsWith('/')) return;
        addItem({
          type: 'Page',
          title: child.title,
          path: child.href,
          description: child.desc,
          searchText: entry.name
        });
      });
    }
  });

  products
    .filter((product) => product.isActive !== false)
    .forEach((product) => {
      const id = product.id || product._id;
      if (!id) return;
      addItem({
        type: 'Product',
        title: product.title || product.name,
        path: `/product/${encodeURIComponent(id)}`,
        description: product.shortDesc || product.description || product.category,
        searchText: collectSearchableText(product).join(' ')
      });
    });

  academyCourses
    .filter((course) => (
      course.isActive !== false
      && course.isPublished !== false
      && course.status?.toLowerCase() !== 'draft'
    ))
    .forEach((course) => {
      const id = course.id || course._id;
      if (!id) return;
      addItem({
        type: 'Course',
        title: course.title || course.name,
        path: `/academy/${encodeURIComponent(id)}`,
        description: course.shortDesc || course.description || course.category,
        searchText: collectSearchableText(course).join(' ')
      });
    });

  (siteContent.blogs || [])
    .filter((blog) => (
      blog.isPublished !== false
      && blog.status?.toLowerCase() !== 'draft'
    ))
    .forEach((blog) => {
      const id = blog.slug || blog.id || blog._id;
      if (!id) return;
      addItem({
        type: 'Blog',
        title: blog.title,
        path: `/blog/${encodeURIComponent(id)}`,
        description: blog.shortDesc || blog.excerpt || blog.category,
        searchText: collectSearchableText(blog).join(' ')
      });
    });

  vipMarkets.forEach((group) => {
    const title = group.name || group.title || group.groupName || group.symbol;
    if (!title) return;
    addItem({
      type: 'VIP Group',
      title,
      path: '/vip-groups',
      description: group.shortDesc || group.description || group.category,
      searchText: collectSearchableText(group).join(' ')
    });
  });

  return items;
};

export const searchSiteIndex = (items, query) => {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];
  const terms = normalizedQuery.split(' ');

  return items
    .map((item) => {
      if (!terms.every((term) => item.searchableText.includes(term))) return null;
      const title = normalizeSearchText(item.title);
      const category = normalizeSearchText(item.type);
      let score = 0;
      if (title === normalizedQuery) score += 1000;
      else if (title.startsWith(normalizedQuery)) score += 700;
      else if (title.includes(normalizedQuery)) score += 500;
      if (category === normalizedQuery) score += 100;
      score += terms.reduce((total, term) => total + (title.includes(term) ? 30 : 0), 0);
      return { item, score };
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score || left.item.title.localeCompare(right.item.title))
    .slice(0, 8)
    .map(({ item }) => item);
};
