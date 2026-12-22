import type { ReactNode } from 'react';
import type { RobotLook } from '../render/robots';
import { robotUrl, spriteUrl } from '../render/things';

const icon = (body: ReactNode) => () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    {body}
  </svg>
);
export const PlayIcon = icon(<path d="M7 4.5v15l12-7.5z" fill="currentColor" />);
export const StepIcon = icon(<><path d="M5 5v14l9-7z" fill="currentColor" /><path d="M19 5v14" /></>);
export const StopIcon = icon(<rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor" />);
export const ResetIcon = icon(<><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" /><path d="M4 3.5v5h5" /></>);
export const UndoIcon = icon(<><path d="M8 5 3.5 9.5 8 14" /><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-4" /></>);
export const SpeakerIcon = icon(<><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4" /></>);
export const BulbIcon = icon(<><path d="M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8z" /><path d="M9.5 20.5h5" /></>);
export const HomeIcon = icon(<path d="M3.5 11.5 12 4l8.5 7.5M6 10v10h12V10" />);
export const MapIcon = icon(<><circle cx="5.5" cy="18" r="2.5" /><circle cx="18.5" cy="6" r="2.5" /><path d="M8 18h7a3.5 3.5 0 0 0 0-7H9a2.5 2.5 0 0 1 0-5h7" /></>);
export const CogIcon = icon(<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></>);
export const NextIcon = icon(<path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const TrashIcon = icon(<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />);
export const ExitIcon = icon(<><path d="M13 5H6v10h7" /><path d="M6 15v5h12M14.500 16.500 18.500 20l-4 3.500" /></>);
export const BrushIcon = icon(<><path d="M20 4 10 14" /><path d="M9 13c-3 0-4 2-4 4s-1 2-2 2c3 2 9 1.500 9-3z" fill="currentColor" /></>);
export const LockIcon = icon(<><rect x="5" y="11" width="14" height="9.5" rx="2" fill="currentColor" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const AlertIcon = icon(<><path d="M12 3.5 22 20H2z" /><path d="M12 10v4.5M12 17.2v.1" /></>);

export const Star = ({ on, className = '' }: { on: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`star ${on ? 'on' : ''} ${className}`} aria-hidden="true">
    <path d="m12 2 3 6.6 7.1.8-5.3 4.8 1.5 7L12 17.6l-6.3 3.6 1.5-7L1.9 9.4 9 8.6z" />
  </svg>
);

/** "robot" is the robot of the given world. */
export const Sprite = ({ name, world = 1, className = '' }: { name: string; world?: number; className?: string }) => (
  <img src={spriteUrl(name === 'robot' ? `robot${world}` : name)} alt="" draggable={false} className={`sprite ${className}`} />
);
export const Robot = ({ world, look, className = '' }: { world: number; look: RobotLook; className?: string }) => (
  <img src={robotUrl(world, look)} alt="" draggable={false} className={`sprite ${className}`} />
);
