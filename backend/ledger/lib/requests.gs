// 通行碼、一次只寫一筆、同一個請求只算一次。

function checkKey_(key) {
  const real = PropertiesService.getScriptProperties().getProperty(SITE_KEY);
  if (!real || String(key) !== real) throw new Error('這個網址不能用了，請跟傳給你的人要新的網址。');
}

function withLock_(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('現在有人也在記，請再按一次。');
  try {
    return work();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function webWrite_(key, id, work) {
  checkKey_(key);
  return withLock_(() => {
    settlePeople_();
    const cache = CacheService.getScriptCache();
    const cacheKey = 'done_' + String(id).slice(0, 60);
    const done = cache.get(cacheKey);
    const result = done ? JSON.parse(done) : work();
    if (!done) cache.put(cacheKey, JSON.stringify(result), 21600);
    SpreadsheetApp.flush();
    result.state = webState_();
    return result;
  });
}
