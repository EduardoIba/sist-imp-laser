import {
  HOMOLOGATION_ACCOUNTS,
  isHomologationProject,
  isHomologationMasterUsername,
} from '../auth/homologationAccounts.js';

const usernamePattern = /^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$/;

export function loginAlias(username) {
  const normalized = String(username ?? '')
    .trim()
    .toLowerCase();
  if (!usernamePattern.test(normalized)) return null;
  return normalized + '@login.importlaser.invalid';
}

export function createSupabaseApi(url, key, accessToken) {
  async function request(path, { body, token = accessToken, ...options } = {}) {
    const response = await fetch(new URL(path, url), {
      ...options,
      method: options.method || (body === undefined ? 'GET' : 'POST'),
      headers: {
        apikey: key,
        ...(token && { Authorization: `Bearer ${token}` }),
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw Object.assign(
        new Error(
          data?.message ||
            data?.msg ||
            data?.error_description ||
            (typeof data?.error === 'string' ? data.error : null) ||
            `Supabase: HTTP ${response.status}`,
        ),
        {
          status: response.status,
          code: data?.code,
          ...(path === '/functions/v1/meudanfe-lookup' && { reference: data?.reference }),
          retryAfter: response.headers.get('Retry-After'),
        },
      );
    }
    return data;
  }

  return {
    async signIn(username, password, sector) {
      const alias =
        sector && isHomologationProject(url) && isHomologationMasterUsername(username)
          ? HOMOLOGATION_ACCOUNTS.find((account) => account.sector === sector)?.username
          : username;
      const email = loginAlias(alias);
      if (!email || typeof password !== 'string' || !password)
        throw new Error('Usuário ou senha inválidos.');
      try {
        return await request('/auth/v1/token?grant_type=password', {
          token: null,
          body: { email, password },
        });
      } catch (error) {
        if ([400, 401].includes(error.status)) {
          try {
            return await request('/functions/v1/account-access', {
              token: null,
              body: { action: 'login', username: email.split('@')[0], password },
            });
          } catch (managedError) {
            if (managedError.status !== 404) error = managedError;
          }
        }
        if (error.status === 429) {
          const seconds = Number(error.retryAfter) || 60;
          throw Object.assign(new Error('Muitas tentativas. Aguarde antes de tentar novamente.'), {
            waitSeconds: Math.min(900, Math.max(1, seconds)),
          });
        }
        throw new Error(
          error.status && error.status < 500
            ? 'Usuário ou senha inválidos.'
            : 'Não foi possível entrar. Tente novamente em instantes.',
        );
      }
    },
    refresh: (refreshToken) =>
      request('/auth/v1/token?grant_type=refresh_token', {
        token: null,
        body: { refresh_token: refreshToken },
      }),
    signOut: () => request('/auth/v1/logout?scope=local', { method: 'POST' }),
    user: () => request('/auth/v1/user', { method: 'GET' }),
    setPassword: (password, token) =>
      request('/auth/v1/user', { method: 'PUT', token, body: { password } }),
    recoverPassword: (email) =>
      request('/functions/v1/account-access', { token: null, body: { action: 'recover', email } }),
    rpc: (name, body = {}, query) =>
      request(`/rest/v1/rpc/${name}${query ? '?' + new URLSearchParams(query) : ''}`, { body }),
    invokeFunction: (name, body = {}) => request(`/functions/v1/${name}`, { body }),
    select: (table, query) => request(`/rest/v1/${table}?${new URLSearchParams(query)}`),
    async uploadObject(bucket, path, file) {
      const response = await fetch(new URL(`/storage/v1/object/${bucket}/${path}`, url), {
        method: 'POST',
        headers: {
          apikey: key,
          ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
          'Content-Type': file.type || 'application/octet-stream',
          'x-upsert': 'false',
        },
        body: file,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || `Supabase Storage: HTTP ${response.status}`,
        );
      return data;
    },
    async removeObject(bucket, path) {
      return request(`/storage/v1/object/${bucket}/${path}`, { method: 'DELETE' });
    },
    async signedObjectUrl(bucket, path) {
      const result = await request(`/storage/v1/object/sign/${bucket}/${path}`, {
        body: { expiresIn: 300 },
      });
      const signedPath = result.signedURL.startsWith('/storage/v1')
        ? result.signedURL
        : `/storage/v1${result.signedURL.startsWith('/') ? result.signedURL : `/${result.signedURL}`}`;
      return new URL(signedPath, url).href;
    },
  };
}
