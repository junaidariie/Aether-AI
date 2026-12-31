import { get, write, read, token, request, clearSession } from "./api";
export function session() {
  return token() && read("aether.auth.user")?.id != null
    ? read("aether.auth.user")
    : null;
}
export async function authenticate(register, username, password) {
  const data = await get(register ? "/auth/register" : "/auth/login", {
    json: { username, password },
    auth: false,
  });
  if (!data.access_token || data.user_id == null || !data.username)
    throw Error("Invalid sign-in response.");
  const user = { id: data.user_id, username: data.username };
  write("aether.auth.user", user);
  write("aether.auth.token", data.access_token);
  return user;
}
export function logout() {
  request("/auth/logout", { method: "POST" }).catch(() => {});
  clearSession();
}
