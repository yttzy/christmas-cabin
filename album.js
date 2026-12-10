// ============================================================================
// album.js — IndexedDB Persistent Polaroid Photo Album Manager
// Preloads 2K cabin Polaroid memories & supports uploading custom local photos
// (PC file picker + mobile/tablet native gallery), auto square/4:3 fit,
// editable handwritten date & caption, swipe/arrow navigation, lightbox zoom.
// ============================================================================

const DB_NAME = 'ChristmasCabinAlbumDB';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

const DEFAULT_PHOTOS = [
  {
    id: 'preset_cabin_panorama',
    src: './assets/polaroids/cabin_panorama.jpg',
    date: '2026.12.24',
    caption: '极光夜的圣诞小屋，壁炉正旺',
    preset: true,
    createdAt: 1,
  },
  {
    id: 'preset_sleeping_cat',
    src: './assets/polaroids/sleeping_cat.jpg',
    date: '2026.12.24',
    caption: '烤着炉火打呼噜的橘猫小披风',
    preset: true,
    createdAt: 2,
  },
  {
    id: 'preset_cozy_table',
    src: './assets/polaroids/cozy_table.jpg',
    date: '2026.12.25',
    caption: '热牛奶、曲奇饼干与复古拍立得相册',
    preset: true,
    createdAt: 3,
  },
  {
    id: 'preset_nutcracker',
    src: './assets/polaroids/nutcracker.jpg',
    date: '2026.12.25',
    caption: '守卫圣诞夜的木漆胡桃夹子小卫兵',
    preset: true,
    createdAt: 4,
  },
  {
    id: 'preset_extra_cocoa',
    src: './assets/polaroids/extra_cocoa_cookies.jpg',
    date: '2026.12.25',
    caption: '烛光下的棉花糖热可可与笑脸姜饼人',
    preset: true,
    createdAt: 5,
  },
];

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise(storeOp) {
  return new Promise((resolve, reject) => {
    storeOp.onsuccess = () => resolve(storeOp.result);
    storeOp.onerror = () => reject(storeOp.error);
  });
}

export async function loadAllPhotos() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const items = await txPromise(store.getAll());
    if (!items || items.length === 0) {
      // Seed defaults on first visit
      const wtx = db.transaction(STORE_NAME, 'readwrite');
      const wstore = wtx.objectStore(STORE_NAME);
      for (const p of DEFAULT_PHOTOS) {
        wstore.put(p);
      }
      await new Promise((res) => { wtx.oncomplete = res; });
      return [...DEFAULT_PHOTOS];
    }
    // Migrate old preset wording ("暖金圣诞小屋" -> "圣诞小屋") automatically for returning visitors
    const migrated = items.filter((p) => p.caption && p.caption.includes('暖金'));
    if (migrated.length) {
      const wtx = db.transaction(STORE_NAME, 'readwrite');
      const wstore = wtx.objectStore(STORE_NAME);
      for (const p of migrated) {
        p.caption = p.caption.replace(/暖金圣诞小屋|暖金小屋/g, '圣诞小屋');
        wstore.put(p);
      }
      await new Promise((res) => { wtx.oncomplete = res; });
    }
    // Ensure any newly added preset Polaroids (e.g. extra cocoa) are gently seeded once
    const existingIds = new Set(items.map((x) => x.id));
    const missing = DEFAULT_PHOTOS.filter((p) => p.id === 'preset_extra_cocoa' && !existingIds.has(p.id));
    if (missing.length) {
      const wtx = db.transaction(STORE_NAME, 'readwrite');
      const wstore = wtx.objectStore(STORE_NAME);
      for (const p of missing) {
        wstore.put(p);
        items.push(p);
      }
      await new Promise((res) => { wtx.oncomplete = res; });
    }
    items.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return items;
  } catch (err) {
    console.warn('[Album] IndexedDB unavailable, falling back to memory:', err);
    return [...DEFAULT_PHOTOS];
  }
}

export async function savePhotoRecord(record) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (err) {
    console.warn('[Album] Save failed:', err);
  }
  return record;
}

export async function deletePhotoRecord(id) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await new Promise((res) => { tx.oncomplete = res; });
  } catch (err) {
    console.warn('[Album] Delete failed:', err);
  }
}

// Resize & center-crop uploaded image to a crisp Polaroid JPEG data URL (max 960px)
export function processUploadedImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('无法读取图片文件'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式不支持'));
      img.onload = () => {
        // Polaroid aspect ratio 4:3 or 1:1 — use 920x780 warm Polaroid frame
        const targetW = 920;
        const targetH = 780;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        // Cover crop
        const srcRatio = img.width / img.height;
        const dstRatio = targetW / targetH;
        let sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = (img.height - sh) / 2;
        }

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function formatTodayDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}
