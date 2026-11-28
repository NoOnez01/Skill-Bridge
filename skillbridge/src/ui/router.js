// '#/a/b?x=1' → { path: ['a', 'b'], query: { x: '1' } }

const decode = (s) => {
  try { return decodeURIComponent(s); } catch { return s; }
};

export function parseRoute(hash) {
  const [pathPart, queryPart = ''] = hash.replace(/^#\/?/, '').split('?');
  const path = pathPart.split('/').filter(Boolean).map(decode);
  const query = {};
  for (const [k, v] of new URLSearchParams(queryPart)) query[k] = v;
  return { path, query };
}
