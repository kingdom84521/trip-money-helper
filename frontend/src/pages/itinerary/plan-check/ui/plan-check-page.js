import { currentTrip } from '../../../../entities/trip/index.js';
import { api, shortDate, weekdayOf } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, box, button, heading, linkButton, muted, pageHeader } from '../../../../shared/ui/index.js';

const issueRow = ({ label, problem }) => h('div', { class: 'issue' }, h('b', {}, label), h('span', { class: 'muted' }, problem));

async function lock(page) {
  if (await page.run(() => api.planLocks.lock(currentTrip.id, page.params.date))) page.back();
}

/** 鎖定之前，先說哪幾站會有問題。不改也可以照樣鎖定。 */
export const planCheckPage = {
  name: 'plan-check',
  isLive: true,
  render: page => {
    const { date } = page.params;
    const { id, info } = currentTrip;
    const issues = api.planLocks.issues(id, date);
    const others = api.planLocks.stepCount(id, date) - issues.length;
    const url = api.sheetLinks.itinerary(info);
    return {
      header: pageHeader(page, `鎖定 ${shortDate(date)}（${weekdayOf(date)}）`),
      main: [
        box(heading(issues.length ? `有 ${issues.length} 站要注意` : '每一站都可以用'), issues.map(issueRow)),
        issues.length > 0 && others > 0 && muted(`其他 ${others} 站都可以用。`),
        url && linkButton('去試算表改', url)
      ],
      footer: actions(
        button(page.isBusy ? '鎖定中' : issues.length ? '照樣鎖定' : '鎖定', () => lock(page), {
          kind: 'go',
          disabled: page.isBusy
        })
      )
    };
  }
};
