import { dateTextToSerial, isDateText } from '../../../common/dates.js';

/** 網站寫在試算表上的標記和隱藏欄位。 */
export const MARK_KEY = 'tripSplit';
export const ID_COLUMN = '網站代號';
export const BACKUP_COLUMN = '網站備份';

const ALPHABET = 26;
const letter = index => String.fromCharCode(65 + index);

export const columnLetter = index =>
  (index >= ALPHABET ? letter(Math.floor(index / ALPHABET) - 1) : '') + letter(index % ALPHABET);
export const tabRange = title => `'${title.replace(/'/g, "''")}'!`;

const isLink = value => Boolean(value?.url);

/** 寫進試算表的內容。前面加單引號，試算表才不會把文字當成公式。 */
export function toCell(value) {
  if (isLink(value)) return `=HYPERLINK("${value.url}","${value.text}")`;
  return typeof value === 'string' && value && !isDateText(value) ? `'${value}` : value;
}

const asText = value => String(value ?? '');

/** 試算表讀回來的內容和要寫的是不是一樣。日期讀回來是天數。 */
export function isSameCell(current, wanted) {
  const expected = isLink(wanted) ? wanted.text : isDateText(wanted) ? dateTextToSerial(wanted) : wanted;
  return asText(current) === asText(expected);
}

export const randomSheetId = () => 1 + Math.floor(Math.random() * 2e9);

export function uniqueTitle(tabs, title) {
  let name = title;
  for (let n = 2; tabs.some(tab => tab.title === name); n++) name = `${title} ${n}`;
  return name;
}

export const markTab = (sheetId, about) => ({
  createDeveloperMetadata: {
    developerMetadata: {
      metadataKey: MARK_KEY,
      metadataValue: JSON.stringify(about),
      location: { sheetId },
      visibility: 'DOCUMENT'
    }
  }
});

export const updateMark = (sheetId, about) => ({
  updateDeveloperMetadata: {
    dataFilters: [{ developerMetadataLookup: { metadataKey: MARK_KEY, metadataLocation: { sheetId } } }],
    developerMetadata: { metadataValue: JSON.stringify(about) },
    fields: 'metadataValue'
  }
});

export const removeMark = metadataId => ({
  deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId } } }
});
