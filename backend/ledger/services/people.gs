// 誰是誰。每個人自己加入、自己取名字，所以名字會變。名單上的每個人有一個不會變的代號（tag），
// 手機用只有自己知道的 id 認領那個人，之後只有那支手機可以改名字。這些都存在程式的屬性裡，試算表看不到。
const PERSON = 'person_';
const RENAMING = 'renaming'; // 改名字改到一半，下次要接著改完
const NAME_LENGTH = 20;
const NAME_KEYS = ['payer', 'by', 'from', 'to', 'name'];
// 網站送來的參數裡，哪幾個直接就是名字
const NAME_ARGUMENTS = {
  webSavePhone: [0],
  webTestPush: [0],
  webUndoExtra: [2],
  webDropExtra: [2],
  webRemoveOrder: [2],
  webSetStop: [3]
};

function people_() {
  return Object.entries(PropertiesService.getScriptProperties().getProperties())
    .filter(([key]) => key.startsWith(PERSON))
    .map(([, text]) => JSON.parse(text));
}

function savePerson_(person) {
  PropertiesService.getScriptProperties().setProperty(PERSON + person.tag, JSON.stringify(person));
}

// 給網站看的，不包含每個人的 id。was 是以前用過的名字
function publicPeople_() {
  const names = ledgerMembers_();
  return people_()
    .filter(p => p.name && names[p.slot] === p.name)
    .sort((a, b) => a.slot - b.slot)
    .map(p => ({ tag: p.tag, name: p.name, isClaimed: Boolean(p.id), was: p.was }));
}

// 名單也可以直接在試算表改，所以每次先對一次：名字一樣的是同一個人，換了位置也是；位置一樣、名字不一樣的是改了名字
function settlePeople_() {
  finishRenaming_();
  const waiting = new Map(
    ledgerMembers_()
      .map((name, slot) => [slot, name])
      .filter(([, name]) => name)
  );
  const slotOf = name => [...waiting].find(([, n]) => n === name)?.[0];
  const rest = people_().filter(p => {
    const slot = slotOf(p.name);
    if (slot === undefined) return true;
    waiting.delete(slot);
    if (slot !== p.slot) savePerson_(Object.assign(p, { slot: slot }));
    return false;
  });
  rest.forEach(p => {
    const name = waiting.get(p.slot);
    waiting.delete(p.slot);
    if (name) savePerson_(renamed_(p, name));
    else if (p.slot >= 0) savePerson_(Object.assign(p, { slot: -1 })); // 從名單拿掉了，寫回來還是同一個人
  });
  waiting.forEach((name, slot) =>
    savePerson_({ tag: Utilities.getUuid().replace(/-/g, '').slice(0, 12), slot: slot, name: name, id: '', was: [] })
  );
}

function renamed_(person, name) {
  const was = person.was.filter(n => n !== name && n !== person.name).concat(person.name);
  return Object.assign({}, person, { name: name, was: was });
}

// 別支手機還不知道有人改了名字，送來的還是舊的，所以換成現在的名字再處理。回傳一個把名字換成現在的函式
function currentNames_() {
  const names = ledgerMembers_(),
    people = people_();
  return name => {
    if (!name || names.includes(name)) return name;
    const person = people.find(p => p.was.includes(name));
    return person ? person.name : name;
  };
}

function withCurrentNames_(method, args) {
  if (!args.length || method === 'webJoin' || method === 'webRename') return args;
  const direct = NAME_ARGUMENTS[method] || [],
    current = currentNames_();
  return args.map((arg, i) => (direct.includes(i) ? current(arg) : Object(arg) === arg ? renameIn_(arg, current) : arg));
}

function renameIn_(data, current) {
  const now = Object.assign({}, data);
  NAME_KEYS.filter(k => typeof now[k] === 'string').forEach(k => {
    now[k] = current(now[k]);
  });
  if (Array.isArray(now.share)) now.share = now.share.map(current);
  if (Object(now.extra) === now.extra)
    now.extra = Object.fromEntries(Object.entries(now.extra).map(([name, e]) => [current(name), e]));
  return now;
}

function cleanId_(id) {
  if (!/^[\w-]{16,60}$/.test(String(id))) throw new Error('網站的版本太舊了，請重新整理。');
  return String(id);
}

// person 是要改名字的人，新加入的沒有
function cleanName_(text, person) {
  const name = cleanText_(text, 100);
  if (!name) throw new Error('請填你的名字。');
  if (name.length > NAME_LENGTH) throw new Error('名字最多 ' + NAME_LENGTH + ' 個字。');
  if (/[、,，]|^[=+\-@']/.test(name) || [EVERYONE, NOBODY].includes(name))
    throw new Error('「' + name + '」不能當作名字，請換一個寫法。');
  const others = people_().filter(p => !person || p.tag !== person.tag);
  const same = others.find(p => p.slot >= 0 && p.name === name);
  if (same && !same.id && !person) throw new Error('「' + name + '」已經在名單上了，是你的話就從下面選。');
  if (same) throw new Error('已經有人叫「' + name + '」了，請換一個名字。');
  if (others.some(p => p.name === name || p.was.includes(name))) throw new Error('「' + name + '」有別人用過了，請換一個名字。');
  return name;
}

// 只有 id 是問「我是誰」；加上 tag 是認領名單上的人；加上 name 是新加入的人。同一個 id 送幾次都是同一個人
function join_(data) {
  const id = cleanId_(data.id);
  const known = people_().find(p => p.id === id && p.slot >= 0);
  if (known) return known;
  if (!data.tag && !data.name) return { tag: '', name: '' };
  const tag = data.tag || addPerson_(cleanName_(data.name));
  const person = people_().find(p => p.tag === tag && p.slot >= 0);
  if (!person) throw new Error('名單上沒有這個人了，請重新整理。');
  if (person.id) throw new Error('已經有人是「' + person.name + '」了。');
  savePerson_(Object.assign(person, { id: id }));
  return person;
}

function addPerson_(name) {
  ledgerAddMember_(name);
  settlePeople_();
  return people_().find(p => p.name === name).tag;
}

function rename_(id, text) {
  const person = people_().find(p => p.id === cleanId_(id) && p.slot >= 0);
  if (!person) throw new Error('只能改自己的名字，要在加入這一團的那支手機改。');
  const name = cleanName_(text, person);
  if (name === person.name) return person;
  PropertiesService.getScriptProperties().setProperty(
    RENAMING,
    JSON.stringify({ tag: person.tag, slot: person.slot, old: person.name, now: name })
  );
  finishRenaming_();
  return { tag: person.tag, name: name };
}

function finishRenaming_() {
  const props = PropertiesService.getScriptProperties(),
    task = JSON.parse(props.getProperty(RENAMING) || 'null');
  if (!task) return;
  const person = people_().find(p => p.tag === task.tag);
  if ([task.old, task.now].includes(ledgerMembers_()[task.slot])) {
    ledgerRenameMember_(task.slot, task.old, task.now);
    if (person && person.name !== task.now) savePerson_(renamed_(person, task.now));
  }
  props.deleteProperty(RENAMING);
}

// 有人弄丟手機，沒辦法用原本的名字的時候，在 Apps Script 執行這個。其他人的手機下次打開會自動認領回來，弄丟的人就可以重新選自己
function letEveryoneRejoin() {
  withLock_(() => {
    settlePeople_();
    people_().forEach(p => savePerson_(Object.assign(p, { id: '' })));
  });
}
