import { t } from '../i18n';
import { HomeIcon } from './Icons';
import { go } from './route';

export default function PrivacyScreen() {
  return (
    <main className="paper">
      <header className="bar">
        <button className="btn round" aria-label={t('nav.home')} onClick={() => go('start')}><HomeIcon /></button>
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{t('privacy.title')}</h1>
      </header>
      <article className="card">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <section key={n}><h2>{t(`privacy.${n}.h`)}</h2><p>{t(`privacy.${n}.p`)}</p></section>)}
      </article>
    </main>
  );
}
