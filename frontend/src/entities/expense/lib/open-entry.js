/** 打開一筆：自己記的就修改，別人記的就看那筆消費。 */
export function openEntry(page, { record, order }) {
  if (record) page.open('record', { id: record.id });
  else page.open('order', { row: order.row, item: order.item, date: order.date, amount: order.amount });
}
