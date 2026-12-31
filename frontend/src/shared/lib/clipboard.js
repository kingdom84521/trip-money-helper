/** 回傳有沒有複製到。 */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** 用手機的分享選單，沒有就複製。回傳 'shared'、'copied'、'cancelled' 或 'failed'。 */
export async function shareText(text) {
  if (!navigator.share) return (await copyText(text)) ? 'copied' : 'failed';
  try {
    await navigator.share({ text });
    return 'shared';
  } catch (error) {
    return error.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
