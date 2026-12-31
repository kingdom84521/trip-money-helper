import { currentTrip } from '../../../../entities/trip/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { api, shortDate } from '../../../../shared/api/index.js';
import { showToast } from '../../../../shared/ui/index.js';

const isFromTab = page => ['itinerary', 'expenses', 'split', 'purchases'].includes(page.parentName);

/** 復原：把剛記的刪掉，內容還在，可以改了再記。 */
function offerUndo(screenPage, record) {
  const amount = currentTrip.money.withUnit(api.expenses.preview(record).amount, record.currency);
  showToast(`記好了，${[record.item || shortDate(record.date), amount].join(' ')}`, {
    undo: async () => {
      const isRemoved = await screenPage.run(() => api.expenses.remove(record.id));
      if (isRemoved) screenPage.open('record', { draft: { ...record, opened: null, bought: record.bought || [] } });
    }
  });
}

/** 存好之後去哪裡：還有人要認領就看那筆訂單，其他回到清單或原本的地方。 */
function leave(page, record, isNew) {
  const { opened } = record;
  if (isNew && opened?.open) return page.replace('order', { item: opened.item, date: opened.date, amount: opened.amount });
  if (isNew && isFromTab(page)) return page.reset(opened ? 'split' : 'expenses');
  return page.back();
}

function describeChange(record, isSharing) {
  if (record.trip !== currentTrip.id) return `已經換到「${api.trips.query.find(record.trip).title}」。`;
  return isSharing ? '已經開放分攤。' : '改好了。';
}

/** isSharing 是要放進團裡讓大家分。 */
export async function saveRecord(page, isSharing) {
  const isNew = !page.params.id;
  let saved = null;
  renewInBackground();
  const isDone = await page.run(async () => {
    saved = await (isSharing ? api.expenses.saveAndShare(page.state.record) : api.expenses.save(page.state.record));
  });
  if (!isDone) return;
  leave(page, saved, isNew);
  if (isNew) offerUndo(page.shownPage, saved);
  else showToast(describeChange(saved, isSharing));
}

export async function removeRecord(page) {
  if (await page.run(() => api.expenses.remove(page.params.id))) page.back();
}
