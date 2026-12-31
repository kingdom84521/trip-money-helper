import { ApiError, ErrorKind } from '../../common/api-error.js';

/** 填的內容有問題就丟錯誤，訊息直接給使用者看。沒有問題的是空字串或 false。 */
export function requireValid(...problems) {
  const problem = problems.find(Boolean);
  if (problem) throw new ApiError(ErrorKind.REJECTED, problem);
}

export const TOO_EARLY = '還沒到那天，不能先記。';
