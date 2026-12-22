import * as Blockly from 'blockly/core';
import { useEffect, useRef, useState } from 'react';
import { setWords, themeFor, usesWords } from '../blocks/blocks';
import { useProBlocks } from '../blocks/pro';
import { t } from '../i18n';
import { isCourse, type AnyMission } from '../missions';
import type { MissionProgress } from '../store/progress';
import { PythonEditor } from './PythonEditor';

function Blocks({ mission, program }: { mission: AnyMission; program: Record<string, unknown> }) {
  const host = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (isCourse(mission)) useProBlocks();
    else setWords(usesWords(mission));
    const w = Blockly.inject(host.current!, {
      renderer: 'zelos', theme: themeFor(mission), media: './blockly-media/', readOnly: true, sounds: false,
      zoom: { startScale: 0.7, pinch: true, wheel: false, controls: false }, move: { scrollbars: true, drag: true, wheel: true },
    });
    try {
      Blockly.serialization.workspaces.load(program, w);
    } catch {
      setBroken(true);
    }
    return () => w.dispose();
  }, []);
  return broken ? <p>{t('teacher.noWork')}</p> : <div ref={host} className="work-blocks" />;
}

/** Shows a program without letting anyone change it. */
export default function WorkView({ mission, work }: { mission: AnyMission; work: Partial<MissionProgress> | null }) {
  const python = isCourse(mission) && mission.mode === 'python';
  const parts = Object.values(work?.build ?? {});
  if (python ? !work?.code : !work?.program) return <p>{t('teacher.noWork')}</p>;
  return (
    <>
      {parts.length > 0 && <p>{t('teacher.parts', { parts: parts.map((p) => t(`part.${p}`)).join(', ') })}</p>}
      {python ? <div className="work-python"><PythonEditor ref={null} text={work!.code!} label={t('teacher.codeView')} /></div> : <Blocks mission={mission} program={work!.program!} />}
    </>
  );
}
