export const getUserDisplayName = (user, fallback = 'Investrade member') => {
  const username = typeof user?.username === 'string' ? user.username.trim() : '';
  if (username) return username;

  const emailUsername = typeof user?.email === 'string'
    ? user.email.split('@')[0].trim()
    : '';
  if (emailUsername) return emailUsername;

  const name = typeof user?.name === 'string' ? user.name.trim() : '';
  return name || fallback;
};
