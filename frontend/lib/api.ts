export const API =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1";
let csrf = "";
export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (csrf) headers.set("X-CSRF-Token", csrf);
  let response: Response;
  try {
    response = await fetch(API + path, {
      ...options,
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000),
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Unable to connect. Check your connection and try again.",
      "NETWORK",
      0,
    );
  }
  const data = await response.json().catch(() => {
    throw new ApiError(
      "Invalid response",
      "INVALID_RESPONSE",
      response.status >= 400 ? response.status : 502,
    );
  });
  if (!response.ok)
    throw new ApiError(
      data.error?.message ?? "Please try again.",
      data.error?.code ?? "UNKNOWN",
      response.status,
    );
  if (data.csrfToken) csrf = data.csrfToken;
  return data;
}
export const post = (path: string, body: unknown, headers?: HeadersInit) =>
  api(path, { method: "POST", body: JSON.stringify(body), headers });
export const patch = (path: string, body: unknown) =>
  api(path, { method: "PATCH", body: JSON.stringify(body) });
export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export function browserToken() {
  let value = localStorage.getItem("campusfix-browser");
  if (!value) {
    value = randomToken();
    localStorage.setItem("campusfix-browser", value);
  }
  return value;
}
export function upload(
  path: string,
  file: File,
  onProgress: (percent: number) => void,
  fields: Record<string, string> = {},
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", API + path);
    xhr.withCredentials = true;
    if (csrf) xhr.setRequestHeader("X-CSRF-Token", csrf);
    xhr.timeout = 45000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          "The photo upload failed. Retry or continue without it.",
          "NETWORK",
          0,
        ),
      );
    xhr.ontimeout = xhr.onerror;
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else
          reject(
            new ApiError(
              data.error?.message ?? "Photo upload failed.",
              data.error?.code ?? "UPLOAD",
              xhr.status,
            ),
          );
      } catch {
        reject(new Error("Photo upload failed."));
      }
    };
    const form = new FormData();
    form.append("photo", file);
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    xhr.send(form);
  });
}
export async function compressImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new ApiError(
      "Choose a JPEG, PNG or WebP image.",
      "INVALID_IMAGE",
      400,
    );
  if (file.size > 20 * 1024 * 1024)
    throw new ApiError(
      "Choose an image smaller than 20 MB.",
      "INVALID_IMAGE",
      400,
    );
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value ? resolve(value) : reject(new Error("Unable to prepare image.")),
      "image/jpeg",
      0.82,
    ),
  );
  return new File([blob], "campus-report.jpg", { type: "image/jpeg" });
}
