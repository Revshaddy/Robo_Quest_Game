import { useSession } from '../class/student';
import { t } from '../i18n';
import { AlertIcon } from './Icons';
import { go } from './route';

/** Tells a student in a class whether their progress has arrived. */
export function SavedState() {
  const session = useSession();
  if (!session) return null;
  const { state, nickname } = session;
  return (
    <p className={`saved-state ${state}`} role="status">
      <b>{nickname}</b>
      <span>{state !== 'saved' && <AlertIcon />} {t(`class.${state}`)}</span>
      {state === 'ended' && <button className="btn" onClick={() => go('join')}>{t('class.again')}</button>}
    </p>
  );
}
