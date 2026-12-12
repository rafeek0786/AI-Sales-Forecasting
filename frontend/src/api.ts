export async function request<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : typeof data.error === "string"
          ? data.error
          : `Request failed (${response.status})`,
    );
  }
  return response.json() as Promise<T>;
}
export function post<T>(
  url: string,
  csrf: string,
  body: unknown = {},
): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(body),
  });
}
export function importFile<T>(csrf: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  return request<T>("/api/upload", {
    method: "POST",
    headers: { "X-CSRF-Token": csrf },
    body: form,
  });
}
