const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(init.headers || {}) },
      ...init,
    });
  } catch {
    throw new ApiError("连不上服务器，请检查网络后重试", 0);
  }
  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("服务器返回了无法解析的内容", response.status);
  }
  if (!response.ok || !payload?.ok) {
    throw new ApiError(payload?.error || `请求失败（${response.status}）`, response.status);
  }
  return payload.data as T;
}

export const api = {
  get<T>(path: string) {
    return request<T>(path);
  },
  post<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
  },
  base: API_BASE,
};
