import { apiUrl } from './api';

const TOKEN_KEY = 'aether.auth.token';
const USER_KEY = 'aether.auth.user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(data) {
  localStorage.setItem(TOKEN_KEY, data.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify({ id: data.user_id, username: data.username }));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function authPost(path, body) {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status})`);
  }
  return data;
}

export async function register(username, password) {
  const data = await authPost('/auth/register', { username, password });
  saveSession(data);
  return data;
}

export async function login(username, password) {
  const data = await authPost('/auth/login', { username, password });
  saveSession(data);
  return data;
}

export function logout() {
  clearSession();
}
