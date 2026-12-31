import { currentTrip } from '../../../../entities/trip/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { api, shortDate } from '../../../../shared/api/index.js';
import { flag, h } from '../../../../shared/lib/index.js';
import {
  actions,
  button,
  card,
  cardInput,
  chips,
  columnsForNames,
  dateField,
  field,
  pageHeader,
  showToast,
  textInput
} from '../../../../shared/ui/index.js';

const MOST_COLUMNS = 4;
const METHOD_COLUMNS = 3;
const NOTIFIED = 'sent';

const preview = repayment => api.debts.query.previewRepayment(repayment);
const linesTotal = (repayment, picks) => preview({ ...repayment, picks }).pickedTotal;

/** 從某一筆消費按「給錢了」進來，就先選好那一筆。 */
function start({ to, item, date }) {
  const draft = api.debts.draftRepayment(currentTrip.id, to);
  const picks = preview(draft)
    .lines.filter(line => line.item === item && line.date === date)
    .map(({ key }) => key);
  return { repayment: picks.length ? withPicks(draft, picks) : draft };
}

function withPicks(repayment, picks) {
  const { money } = currentTrip;
  return { ...repayment, picks, amount: picks.length ? money.format(linesTotal(repayment, picks), repayment.currency) : '' };
}

function pickRow(page, line) {
  const { money } = currentTrip;
  const { repayment } = page.state;
  const picks = line.isPicked ? repayment.picks.filter(key => key !== line.key) : [...repayment.picks, line.key];
  const lack = () => preview(page.state.repayment).lines.find(({ key }) => key === line.key)?.lack;
  return h(
    'button',
    {
      type: 'button',
      role: 'checkbox',
      class: 'pick',
      'aria-checked': flag(line.isPicked),
      onclick: () => page.set({ repayment: withPicks(page.state.repayment, picks) })
    },
    h('span', { class: 'tick', 'aria-hidden': 'true' }),
    h('span', { class: 'what' }, h('b', {}, line.item), h('span', { class: 'muted' }, shortDate(line.date))),
    h(
      'span',
      { class: 'cost' },
      h('b', {}, money.withUnit(line.amount, line.currency)),
      page.live(() => h('span', { class: 'short' }, lack() > 0 && `還差 ${money.withUnit(lack(), repayment.currency)}`))
    )
  );
}

/** 記完之後，兩個人之間還差多少。 */
function resultLine(repayment, money) {
  const { rest, slack } = preview(repayment);
  const { to, currency } = repayment;
  const amount = money.withUnit(Math.abs(rest), currency);
  if (Math.abs(rest) <= slack) return h('div', { class: 'total' }, `記完，你和${to}`, h('b', {}, '互不相欠'));
  return h('div', { class: 'total' }, rest > 0 ? `記完，你還欠${to}` : `記完，變成${to}欠你`, h('b', {}, amount));
}

async function save(page) {
  const { repayment } = page.state;
  let result = null;
  renewInBackground();
  const isDone = await page.run(async () => {
    result = await api.debts.saveRepayment(repayment);
  });
  if (!isDone) return;
  const settled = result.done?.length ? `，結清${result.done.join('、')}` : '';
  const told = result.notice === NOTIFIED ? `已經通知${repayment.to}。` : `請自己跟${repayment.to}說一聲。`; // 不說原因：別人有沒有開通知是他自己的事
  page.back();
  showToast(`記好了，你給了${repayment.to} ${currentTrip.money.withUnit(result.amount, repayment.currency)}${settled}。${told}`);
}

function amountCard(page, money) {
  const { repayment } = page.state;
  const { due, slack, lines } = preview(repayment);
  const change = patch => ({ repayment: { ...page.state.repayment, ...patch } });
  const payAll = () => page.set(change({ picks: lines.map(({ key }) => key), amount: money.format(due, repayment.currency) }));
  return card(
    cardInput({
      label: '給了多少錢',
      value: repayment.amount,
      money,
      currency: repayment.currency,
      onType: amount => page.type(change({ amount })),
      onCurrency: currency =>
        page.set(change({ currency, amount: api.debts.query.convertRepayment(page.state.repayment, currency) }))
    }),
    due > slack && button(`全部還清，${money.withUnit(due, repayment.currency)}`, payAll, { kind: 'outline' })
  );
}

/** 記一筆還錢。只能記自己給出去的錢。 */
export const repaymentPage = {
  name: 'repayment',
  start,
  render: page => {
    const { money, members, id, info } = currentTripParts();
    const { repayment } = page.state;
    const { lines } = preview(repayment);
    const { query } = api.debts;
    const others = members.filter(name => name !== info.me);
    const methods = query.methods(id);
    const change = patch => ({ repayment: { ...page.state.repayment, ...patch } });
    return {
      header: pageHeader(page, '記一筆還錢'),
      top: amountCard(page, money),
      main: [
        field(
          '我給了誰',
          chips(others, {
            value: repayment.to,
            columns: Math.min(MOST_COLUMNS, columnsForNames(others)),
            isStrong: true,
            onPick: to => to !== repayment.to && page.set(change({ to, amount: '', picks: [] }))
          })
        ),
        lines.length > 0 &&
          field(
            '結哪幾筆（選填）',
            h(
              'div',
              { class: 'picks' },
              lines.map(line => pickRow(page, line))
            )
          ),
        field(
          '怎麼給',
          chips(methods, { value: repayment.method, columns: METHOD_COLUMNS, onPick: method => page.set(change({ method })) }),
          repayment.method === methods.at(-1) &&
            textInput({
              id: 'other',
              value: repayment.other,
              maxlength: '20',
              'aria-label': '用什麼方式給',
              placeholder: '寫下用什麼方式給',
              onType: other => page.type(change({ other }))
            })
        ),
        dateField({
          value: repayment.date,
          max: api.expenses.latestDate(repayment),
          onChange: date => page.type(change({ date }))
        })
      ],
      footer: actions(
        page.live(() => resultLine(page.state.repayment, money)),
        button(page.isBusy ? '儲存中' : '記下來', () => save(page), { kind: 'go', disabled: page.isBusy })
      )
    };
  }
};

function currentTripParts() {
  const { id, info, context } = currentTrip;
  return { id, info, money: context.money, members: context.members };
}
