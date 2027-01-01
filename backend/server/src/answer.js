const BROKEN = '後端出錯了，請再試一次。';

/** 做一件事，結果變成可以傳出去的 { value } 或 { error, status }。不是要給使用者看的錯誤只記在 Cloudflare。 */
export async function answer(work) {
  try {
    return { value: await work() };
  } catch (error) {
    if (error.status) return { error: error.message, status: error.status };
    console.error(error.stack);
    return { error: BROKEN, status: 500 };
  }
}
