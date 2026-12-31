import { installSteps } from '../../../../features/install-app/index.js';
import { pageHeader } from '../../../../shared/ui/index.js';

/** iPhone 沒有安裝按鈕，只能照步驟自己加。 */
export const installPage = {
  name: 'install',
  render: page => ({ header: pageHeader(page, '安裝到主畫面'), main: installSteps() })
};
