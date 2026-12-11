export const sessionKey = 'blog-admin-session';
export const api = window.BLOG_ADMIN?.api?.replace(/\/$/,'');

export function sessionToken() {
  return localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey);
}

export function setSession(token) {
  sessionStorage.removeItem(sessionKey);
  if (token) localStorage.setItem(sessionKey,token);
  else localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event('blog-admin-session-change'));
}

export async function adminRequest(path, options={}) {
  const token = sessionToken();
  const response = await fetch(api+path,{
    ...options,
    headers:{
      ...(token ? {Authorization:'Bearer '+token} : {}),
      ...(options.body ? {'Content-Type':'application/json'} : {}),
      ...options.headers
    }
  });
  if (response.status === 401 && token && token === sessionToken() && path !== '/auth/exchange') setSession(null);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || '请求失败'),{status:response.status});
  return data;
}
