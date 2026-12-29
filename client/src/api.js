// async function request(path, options = {}) {
//   const res = await fetch('/api' + path, {
//     headers: { 'Content-Type': 'application/json' },
//     ...options,
//   });
//   const data = await res.json().catch(() => ({}));
//   if (!res.ok) throw new Error(data.message || 'Kuch ghalat ho gaya');
//   return data;
// }



// export const api = {
//   get: (path) => request(path),
//   post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
//   put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
//   delete: (path) => request(path, { method: 'DELETE' }),
// };

// // "2026-12-05" jaisi date ko timezone ke chakkar ke baghair dikhana
// export const fmtDate = (d) => {
//   if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
//     const [y, m, day] = d.split('-').map(Number);
//     return new Date(y, m - 1, day).toLocaleDateString('en-GB');
//   }
//   return new Date(d).toLocaleDateString('en-GB');
// };

// const pad = (n) => String(n).padStart(2, '0');
// const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// // Today ki tareekh apne computer ke local time ke hisaab se
// export const today = () => ymd(new Date());
// // n din pehle ki date (daysAgo(1) = Yesterday)
// export const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
// // "2026-12-10" mein n din jodna / ghatana (n negative bhi ho sakta hai)
// export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
// // a se b tak kitne din (b, a ke baad ho to positive)
// export const daysBetween = (a, b) => {
//   const [y1, m1, d1] = a.split('-').map(Number);
//   const [y2, m2, d2] = b.split('-').map(Number);
//   return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
// };

// // Database ka created_at (UTC) -> local time / local date
// const parseCreated = (s) => new Date(s.replace(' ', 'T') + 'Z');
// export const fmtDateTime = (s) =>
//   s ? parseCreated(s).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
// export const fmtTime = (s) => (s ? parseCreated(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
// export const localDateOf = (s) => (s ? ymd(parseCreated(s)) : '');

// // Database ki created_at (UTC, "2026-12-05 10:06:57") ko date mein badalna
// export const fmtCreated = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('en-GB') : '');

// export const imageUrl = (id) => `/api/images/${id}`;

// // Photo ko upload se pehle chhota kar dete hain (max 1200px, JPEG),
// // taake database bhari na ho aur upload tez ho
// export async function resizeImage(file, maxSize = 1200, quality = 0.82) {
//   let bitmap;
//   try {
//     bitmap = await createImageBitmap(file);
//   } catch {
//     throw new Error('Ye photo khul nahi saki (JPG, PNG ya WEBP use karein)');
//   }
//   const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
//   const w = Math.round(bitmap.width * scale);
//   const h = Math.round(bitmap.height * scale);
//   const canvas = document.createElement('canvas');
//   canvas.width = w;
//   canvas.height = h;
//   const ctx = canvas.getContext('2d');
//   ctx.fillStyle = '#ffffff'; // transparent PNG ke peeche safed
//   ctx.fillRect(0, 0, w, h);
//   ctx.drawImage(bitmap, 0, 0, w, h);
//   return new Promise((resolve, reject) =>
//     canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Photo process nahi ho saki'))), 'image/jpeg', quality)
//   );
// }

// export async function uploadImage(partId, blob) {
//   const res = await fetch(`/api/parts/${partId}/images`, {
//     method: 'POST',
//     headers: { 'Content-Type': 'image/jpeg' },
//     body: blob,
//   });
//   const data = await res.json().catch(() => ({}));
//   if (!res.ok) throw new Error(data.message || 'Photo upload nahi hui');
//   return data;
// }

// // Litres dikhane ke liye (2.5, 100, 0.001)
// export const fmtL = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 3 });

// // Kisi bhi table ko CSV file bana kar download karna
// export function downloadCsv(filename, header, rows) {
//   const csv = [header, ...rows]
//     .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
//     .join('\n');
//   const a = document.createElement('a');
//   a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
//   a.download = filename;
//   a.click();
// }





// Live backend URL Vercel environment variable se aayega.
// Local development mein empty rahega aur Vite proxy use hoga.
import { supabase } from "./lib/supabase";
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');


async function request(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const res = await fetch(`${API_BASE_URL}/api${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || data.error || 'Kuch ghalat ho gaya');
  }

  return data;
}


export const api = {
  get: (path) => request(path),
  post: (path, body) =>
    request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) =>
    request(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

// Date formatting
export const fmtDate = (d) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString('en-GB');
  }
  return new Date(d).toLocaleDateString('en-GB');
};

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => ymd(new Date());

export const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ymd(d);
};

export const addDays = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
};

export const daysBetween = (a, b) => {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);

  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000
  );
};

// Database created_at UTC -> local time
const parseCreated = (s) => new Date(s.replace(' ', 'T') + 'Z');

export const fmtDateTime = (s) =>
  s
    ? parseCreated(s).toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

export const fmtTime = (s) =>
  s
    ? parseCreated(s).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

export const localDateOf = (s) =>
  s ? ymd(parseCreated(s)) : '';

export const fmtCreated = (s) =>
  s
    ? new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('en-GB')
    : '';

// Images also use the same backend URL
export const imageUrl = (id) =>
  `${API_BASE_URL}/api/images/${id}`;

// Resize photo before upload
export async function resizeImage(file, maxSize = 1200, quality = 0.82) {
  let bitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Ye photo khul nahi saki (JPG, PNG ya WEBP use karein)');
  }

  const scale = Math.min(
    1,
    maxSize / Math.max(bitmap.width, bitmap.height)
  );

  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error('Photo process nahi ho saki')),
      'image/jpeg',
      quality
    )
  );
}

// Upload image to backend

export async function uploadImage(partId, blob) {
  const { data: { session } } = await supabase.auth.getSession();

  const headers = {
    'Content-Type': 'image/jpeg',
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const res = await fetch(
    `${API_BASE_URL}/api/parts/${partId}/images`,
    {
      method: 'POST',
      headers,
      body: blob,
    }
  );

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || data.error || 'Photo upload nahi hui');
  }

  return data;
}


// Litres formatting
export const fmtL = (n) =>
  Number(n).toLocaleString('en-GB', {
    maximumFractionDigits: 3,
  });

// CSV download
export function downloadCsv(filename, header, rows) {
  const csv = [header, ...rows]
    .map((r) =>
      r
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');

  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv' })
  );
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
