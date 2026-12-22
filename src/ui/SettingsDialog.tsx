import { useState } from 'react';
import { useHasVoice } from '../audio/speech';
import { t } from '../i18n';
import { eraseProgress, setSettings, useSaved, type Settings } from '../store/progress';
import { useSession } from '../class/student';
import { CloseIcon } from './Icons';
import { Modal } from './Modal';

function Toggle({ name, label }: { name: keyof Settings; label: string }) {
  const { settings } = useSaved();
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={settings[name]} onChange={(e) => setSettings({ [name]: e.target.checked })} />
    </label>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [asking, setAsking] = useState(false);
  const voice = useHasVoice();
  const student = useSession();
  return (
    <Modal label={t('settings.title')} onClose={onClose}>
      <div className="modal-head">
        <h2>{t('settings.title')}</h2>
        <button className="btn round" aria-label={t('mission.close')} onClick={onClose}><CloseIcon /></button>
      </div>
      <Toggle name="voice" label={t('settings.voice')} />
      {!voice && <p className="note">{t('settings.noVoice')}</p>}
      <Toggle name="effects" label={t('settings.effects')} />
      <Toggle name="music" label={t('settings.music')} />
      <Toggle name="lessMotion" label={t('settings.motion')} />
      {!student && <h3>{t('settings.grownups')}</h3>}
      {!student && <Toggle name="unlockAll" label={t('settings.unlock')} />}
      <p className="note">{t('settings.keys')}</p>
      <p className="note">{student ? t('settings.privacyClass', { name: student.nickname }) : t('settings.privacyTry')}</p>
      {student ? null : asking ? (
        <div className="confirm" role="alert">
          <p>{t('settings.eraseSure')}</p>
          <div className="row">
            <button className="btn" autoFocus onClick={() => setAsking(false)}>{t('settings.cancel')}</button>
            <button className="btn primary" onClick={() => { eraseProgress(); setAsking(false); }}>{t('settings.eraseYes')}</button>
          </div>
        </div>
      ) : (
        <button className="btn" onClick={() => setAsking(true)}>{t('settings.erase')}</button>
      )}
    </Modal>
  );
}
