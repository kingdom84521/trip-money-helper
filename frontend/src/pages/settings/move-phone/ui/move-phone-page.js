import { currentTrip } from '../../../../entities/trip/index.js';
import { muted, note, pageHeader, qrCode } from '../../../../shared/ui/index.js';

const PRIVATE_NOTE = {
  true: '你的花費和代購只存在這支手機，不會跟著過去。要先在「我的試算表」開一份試算表。',
  false: '新手機也要連接同一個 Google 帳號，你的花費和代購才會跟著過去。'
};

export const movePhonePage = {
  name: 'move-phone',
  render: page => ({
    header: pageHeader(page, '換到新手機'),
    main: [
      qrCode(currentTrip.moveLink(), '換到新手機的 QR code'),
      note('這個 QR code 就是你，不要給別人。'),
      muted('用新手機的相機掃。'),
      muted(PRIVATE_NOTE[currentTrip.info.local === true])
    ]
  })
};
