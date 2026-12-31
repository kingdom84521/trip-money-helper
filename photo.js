// 代購的圖片。拍照或從相簿選，先縮小再存在這支手機（IndexedDB，localStorage 放不下）。
// 有連接 Google 的團，也會存到自己雲端硬碟的「團的名稱 代購圖片」資料夾，換手機時從那裡讀回來。
// 紀錄裡只記 photos: [{ id, file }]，file 是雲端硬碟的檔案，還沒存上去就沒有。
const PHOTO = { SIZE: 1280, QUALITY: 0.8 };
const pictures = {},
  lost = new Set(); // 這次打開網頁已經讀過的圖片；這支手機沒有、所以存不上去的
let photoAt = null; // { photo, drop }，正在看的那一張

function photoBox(mode, work) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('split-photos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('photos');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const db = open.result,
        all = db.transaction('photos', mode),
        ask = work(all.objectStore('photos'));
      all.oncomplete = () => {
        db.close();
        ok(ask.result);
      };
      all.onerror = all.onabort = () => {
        db.close();
        no(all.error);
      };
    };
  });
}
async function addPhoto(source) {
  let picture;
  try {
    picture = await createImageBitmap(source);
  } catch (e) {
    throw new Error('這張圖片打不開，請換一張。');
  }
  const small = Math.min(1, PHOTO.SIZE / Math.max(picture.width, picture.height));
  const canvas = h('canvas', {
      width: Math.max(1, Math.round(picture.width * small)),
      height: Math.max(1, Math.round(picture.height * small))
    }),
    pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height); // 透明的地方變成白色
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', PHOTO.QUALITY)),
    id = newId();
  try {
    await photoBox('readwrite', box => box.put(blob, id));
  } catch (e) {
    throw new Error('這支手機存不下圖片。');
  }
  pictures[id] = URL.createObjectURL(blob);
  return { id };
}
async function loadPhoto(p) {
  let blob = await photoBox('readonly', box => box.get(p.id)).catch(() => null);
  if (!blob && p.file && link.token && tokenLeft() > 0) {
    const res = await fetch(DRIVE + 'files/' + p.file + '?alt=media', {
      headers: { Authorization: 'Bearer ' + link.token }
    }).catch(() => null);
    if (res && res.ok) {
      blob = await res.blob();
      photoBox('readwrite', box => box.put(blob, p.id)).catch(() => {});
    }
  }
  if (blob && !pictures[p.id]) pictures[p.id] = URL.createObjectURL(blob);
  return pictures[p.id];
}
function picture(p, look, alt) {
  const el = h('img', { class: look, alt: alt || '', src: pictures[p.id] });
  if (!pictures[p.id])
    loadPhoto(p).then(url => {
      if (url) el.src = url;
      else if (alt) el.replaceWith(h('p', { class: 'note' }, '這支手機還沒有這張圖片。連接 Google 之後就看得到。'));
    });
  return el;
}
const photosOf = b => (b.wishes ? b.wishes.flatMap(w => w.photos || []) : b.photos || []);
const thumb = b => (b.photos || []).length > 0 && picture(b.photos[0], 'thumb');

// ----- 畫面 -----
function openPhoto(photo, drop) {
  photoAt = { photo, drop };
  into('photo');
}
function photoView() {
  const { photo, drop } = photoAt;
  return [
    h('header', {}, h('h1', {}, '圖片'), backLink()),
    h(
      'main',
      {},
      picture(photo, 'whole', '代購的圖片'),
      drop &&
        h(
          'button',
          {
            type: 'button',
            class: 'link danger',
            onclick: () => {
              if (!sure) {
                sure = true;
                draw(true);
                return;
              }
              drop();
              leave();
            }
          },
          sure ? '確定刪掉' : '刪掉這張'
        )
    )
  ];
}
function photoField(f) {
  const pick = h('input', {
    type: 'file',
    accept: 'image/*',
    multiple: '',
    hidden: '',
    onchange: () => {
      const chosen = [...pick.files];
      send(async () => {
        for (const source of chosen) f.photos = (f.photos || []).concat(await addPhoto(source));
      });
    }
  });
  return field('圖片', [
    h(
      'div',
      { class: 'photos' },
      (f.photos || []).map((p, i) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': '看第 ' + (i + 1) + ' 張圖片',
            onclick: () =>
              openPhoto(p, () => {
                f.photos = f.photos.filter(x => x.id !== p.id);
              })
          },
          picture(p, 'shot')
        )
      ),
      h('button', { type: 'button', class: 'small', disabled: busy, onclick: () => pick.click() }, busy ? '正在加' : '加圖片')
    ),
    pick
  ]);
}

// ----- 存到自己的雲端硬碟 -----
// 拿掉的圖片：手機上的馬上刪，雲端硬碟的下次同步時丟到垃圾桶
function dropPhotos(list) {
  if (!list || !list.length) return;
  list.forEach(p => {
    delete pictures[p.id];
    photoBox('readwrite', box => box.delete(p.id)).catch(() => {});
  });
  link.photosGone = (link.photosGone || []).concat(list.map(p => p.file).filter(Boolean));
  saveLink();
}
const waitingPhotos = () =>
  BOOK.trips().flatMap(t =>
    buys
      .filter(b => b.trip === t.id)
      .flatMap(b =>
        photosOf(b)
          .filter(p => !p.file && !lost.has(p.id))
          .map(p => ({ t, b, p }))
      )
  );
async function photoFolder(t) {
  const key = BOOK.idOf(t);
  link.folders = link.folders || {};
  if (link.folders[key] && !(await fileGone(link.folders[key]))) return link.folders[key];
  const q = "appProperties has { key='photos' and value='" + key + "' } and trashed=false";
  const there = (await api(DRIVE + 'files?' + new URLSearchParams({ q, orderBy: 'createdTime', fields: 'files(id)' }))).files[0];
  link.folders[key] = (
    there ||
    (await api(DRIVE + 'files?fields=id', 'POST', {
      name: t.title + ' 代購圖片',
      mimeType: 'application/vnd.google-apps.folder',
      appProperties: { photos: key }
    }))
  ).id;
  saveLink();
  return link.folders[key];
}
async function syncPhotos() {
  for (const id of link.photosGone || []) {
    try {
      await setFile(id, { trashed: true });
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    link.photosGone = link.photosGone.filter(x => x !== id);
    saveLink();
  }
  const folders = {};
  for (const { t, b, p } of waitingPhotos()) {
    const blob = await photoBox('readonly', box => box.get(p.id));
    if (!blob) {
      lost.add(p.id);
      continue;
    } // 在別支手機加的，由那支手機存
    folders[t.id] = folders[t.id] || (await photoFolder(t));
    const line = 'split' + newId(),
      about = { name: (b.name || '代購') + '.jpg', mimeType: 'image/jpeg', parents: [folders[t.id]] };
    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + link.token, 'Content-Type': 'multipart/related; boundary=' + line },
      body: new Blob([
        '--' +
          line +
          '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
          JSON.stringify(about) +
          '\r\n--' +
          line +
          '\r\nContent-Type: image/jpeg\r\n\r\n',
        blob,
        '\r\n--' + line + '--'
      ])
    });
    if (!res.ok) throw new Error('圖片還沒存到雲端硬碟，等一下會再試。');
    const file = (await res.json()).id,
      now = buys.find(x => x.id === b.id);
    if (!now || !photosOf(now).some(x => x.id === p.id)) {
      link.photosGone = (link.photosGone || []).concat(file);
      saveLink();
      continue;
    } // 存的時候剛好被刪掉
    const saved = list => (list || []).map(x => (x.id === p.id ? { ...x, file } : x));
    putBuy({
      ...now,
      photos: saved(now.photos),
      ...(now.wishes && { wishes: now.wishes.map(w => ({ ...w, photos: saved(w.photos) })) })
    });
  }
}
// 選了圖片但是沒有按「記下來」的，隔天清掉
function cleanPhotos() {
  const used = new Set(buys.flatMap(b => photosOf(b).map(p => p.id))),
    old = (Date.now() - 86400000).toString(36);
  photoBox('readonly', box => box.getAllKeys())
    .then(ids =>
      ids.filter(id => !used.has(id) && id < old).forEach(id => photoBox('readwrite', box => box.delete(id)).catch(() => {}))
    )
    .catch(() => {});
}
