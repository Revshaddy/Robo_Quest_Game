import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { setMusicWorld, updateMusic } from '../audio/sound';
import { t } from '../i18n';
import { courseSandboxFor, isCourse, missionById, missionsInWorld, sandboxFor } from '../missions';
import { isOpen, useSaved } from '../store/progress';
import { worldDone } from '../store/rewards';
import { GarageScreen } from './GarageScreen';
import { MapScreen } from './MapScreen';
import { WorldsScreen } from './WorldsScreen';
import { useRoute } from './route';
import { SettingsDialog } from './SettingsDialog';
import { StartScreen } from './StartScreen';
import { Sprite } from './Icons';

const loadMission = () => import('./MissionScreen');
const MissionScreen = lazy(loadMission);
const FreeScreen = lazy(() => import('./FreeScreen'));
const CourseScreen = lazy(() => import('./CourseScreen'));
const CourseFreeScreen = lazy(() => import('./CourseFreeScreen'));
const JoinScreen = lazy(() => import('./JoinScreen'));
const TeacherScreen = lazy(() => import('./TeacherScreen'));
const SkillsScreen = lazy(() => import('./SkillsScreen'));
const PrivacyScreen = lazy(() => import('./PrivacyScreen'));

/** Pages for grown-ups also work on a phone. */
const forPhones = (route: string) => /^(teacher|skills|privacy|class-.+)$/.test(route);

class Catch extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  // Going to another page is a fresh start, so one broken screen does not block the rest.
  retry = () => this.state.broken && this.setState({ broken: false });
  componentDidMount() {
    addEventListener('hashchange', this.retry);
  }
  componentWillUnmount() {
    removeEventListener('hashchange', this.retry);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="notice" role="alert">
        <h1>{t('error.title')}</h1>
        <p>{t('error.text')}</p>
        <button className="btn primary" onClick={() => location.reload()}>{t('error.reload')}</button>
      </main>
    );
  }
}

function Screen({ onSettings }: { onSettings: () => void }) {
  const route = useRoute();
  const [, page, id = ''] = /^(\w+)-(.+)$/.exec(route) ?? [];
  const saved = useSaved();
  const mission = page === 'mission' ? missionById(id) : undefined;
  const world = mission?.world ?? Number(id);
  useEffect(() => setMusicWorld(world || 1), [world]);

  if (route === 'worlds') return <WorldsScreen onSettings={onSettings} />;
  if (route === 'garage') return <GarageScreen />;
  if (route === 'join') return <JoinScreen />;
  if (route === 'teacher' || page === 'class') return <TeacherScreen classId={page === 'class' ? id : undefined} />;
  if (route === 'skills') return <SkillsScreen />;
  if (route === 'privacy') return <PrivacyScreen />;
  const free = page === 'free' && (worldDone(saved, world) || saved.settings.unlockAll);
  const sandbox = free ? sandboxFor(world) : undefined;
  const course = free ? courseSandboxFor(world) : undefined;
  if (course) return <CourseFreeScreen key={route} sandbox={course} onSettings={onSettings} />;
  if (sandbox) return <FreeScreen key={route} sandbox={sandbox} onSettings={onSettings} />;
  if (mission && isCourse(mission) && isOpen(saved, mission.id)) return <CourseScreen key={mission.id} course={mission} onSettings={onSettings} />;
  if (mission && !isCourse(mission) && isOpen(saved, mission.id)) return <MissionScreen key={mission.id} mission={mission} onSettings={onSettings} />;
  const first = missionsInWorld(world)[0];
  if (first && !isOpen(saved, first.id)) return <WorldsScreen onSettings={onSettings} />;
  if (first) return <MapScreen world={world} onSettings={onSettings} />;
  return <StartScreen onSettings={onSettings} />;
}

export function App() {
  const [settings, setSettings] = useState(false);
  const [narrow, setNarrow] = useState(() => innerWidth < 768);
  const [anyway, setAnyway] = useState(false);
  const { settings: s } = useSaved();
  const route = useRoute();

  // Browsers allow sound only after the first tap or key press.
  useEffect(() => {
    const on = () => updateMusic(true);
    addEventListener('pointerup', on, { once: true });
    addEventListener('keyup', on, { once: true });
    const hidden = () => updateMusic(navigator.userActivation?.hasBeenActive ?? true);
    document.addEventListener('visibilitychange', hidden);
    const size = () => setNarrow(innerWidth < 768);
    addEventListener('resize', size);
    void loadMission(); // fetch the mission screen early, so the first mission opens at once
    return () => {
      removeEventListener('pointerup', on);
      removeEventListener('keyup', on);
      document.removeEventListener('visibilitychange', hidden);
      removeEventListener('resize', size);
      updateMusic(false);
    };
  }, []);
  useEffect(() => {
    if (navigator.userActivation?.hasBeenActive) updateMusic(true);
  }, [s.music]);
  useEffect(() => {
    document.documentElement.classList.toggle('calm', s.lessMotion);
  }, [s.lessMotion]);

  if (narrow && !anyway && !forPhones(route)) {
    return (
      <main className="notice">
        <Sprite name="robot" />
        <h1>{t('small.title')}</h1>
        <p>{t('small.text')}</p>
        <button className="btn" onClick={() => setAnyway(true)}>{t('small.anyway')}</button>
      </main>
    );
  }
  return (
    <Catch>
      <Suspense fallback={<main className="notice"><Sprite name="robot" /><p role="status">{t('mission.loading')}</p></main>}>
        <Screen onSettings={() => setSettings(true)} />
      </Suspense>
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </Catch>
  );
}
