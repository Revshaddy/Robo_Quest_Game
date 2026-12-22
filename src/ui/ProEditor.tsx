import * as Blockly from 'blockly/core';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { play } from '../audio/sound';
import { START, themeFor } from '../blocks/blocks';
import { fromPython } from '../blocks/fromPython';
import { addProCategories, appendPro, compilePro, proToolbox, useProBlocks, type ProCompiled } from '../blocks/pro';
import type { Course } from '../engine/course';
import { t } from '../i18n';
import { Modal } from './Modal';

export interface ProHandle {
  mark(id: string | null, kind?: 'running' | 'problem'): void;
  undo(): void;
  remove(): void;
  compile(): ProCompiled;
}
interface Props {
  ref: Ref<ProHandle>;
  course: Course;
  saved?: Record<string, unknown>;
  onChange: (c: ProCompiled, program: Record<string, unknown>) => void;
  onSelect: (canRemove: boolean) => void;
}
type Question = { message: string; value: string; done: (answer: string | null) => void } | null;

/** Word blocks for Worlds 5–6, grouped by what they do. */
export function ProEditor({ ref, course, saved, onChange, onSelect }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const selected = useRef<Blockly.BlockSvg | null>(null);
  const call = useRef({ onChange, onSelect });
  call.current = { onChange, onSelect };
  const [question, setQuestion] = useState<Question>(null);

  const alive = () => (selected.current?.isDisposed() ? null : selected.current);
  function choose(b: Blockly.BlockSvg | null) {
    selected.current = b;
    call.current.onSelect(!!b?.isDeletable());
  }

  useEffect(() => {
    useProBlocks();
    Blockly.dialog.setPrompt((message, value, done) => setQuestion({ message, value, done }));
    const el = host.current!;
    const roomy = el.clientWidth > 560;
    const w = Blockly.inject(el, {
      renderer: 'zelos', theme: themeFor(course), toolbox: proToolbox(course) as Blockly.utils.toolbox.ToolboxDefinition, media: './blockly-media/',
      sounds: false, trashcan: false, comments: false, collapse: false, disable: false,
      zoom: { controls: false, wheel: false, pinch: true, startScale: roomy ? 0.8 : 0.7, minScale: 0.45, maxScale: 1.4 },
      move: { scrollbars: true, drag: true, wheel: true },
    });
    ws.current = w;
    addProCategories(w);
    const flyout = w.getFlyout()!;
    // Blockly's own "auto close" would also add a tapped block by itself, so the palette is closed here instead:
    // on small screens, after use, unless there are only one or two groups to choose from.
    flyout.autoClose = false;
    const closes = !roomy && w.getToolbox()!.getToolboxItems().length > 2;
    const tidy = () => closes && w.getToolbox()!.clearSelection();
    if (!closes) w.getToolbox()!.selectItemByPosition(0);

    const starter = fromPython(course.starter ?? '');
    try {
      Blockly.serialization.workspaces.load(saved ?? starter, w);
      if (w.getBlocksByType(START).length !== 1) throw new Error('no start');
    } catch {
      Blockly.serialization.workspaces.load(starter, w);
    }
    w.clearUndo();
    const report = () => call.current.onChange(compilePro(w), Blockly.serialization.workspaces.save(w));
    report();

    const add = (from: Blockly.Block) => {
      const block = appendPro(w, from, alive());
      if (block.isDeletable()) Blockly.common.setSelected(block);
      choose(block);
      tidy();
      Blockly.renderManagement.finishQueuedRenders().then(() => !block.isDisposed() && w.scrollBoundsIntoView(block.getBoundingRectangleWithoutChildren()));
      play('tap');
    };
    w.addChangeListener((e) => {
      if (e.type === Blockly.Events.SELECTED) {
        const id = (e as Blockly.Events.Selected).newElementId;
        const block = id ? w.getBlockById(id) : null;
        if (block) choose(block);
      } else if (e.type === Blockly.Events.CLICK && (e as Blockly.Events.Click).targetType === 'workspace') {
        choose(null);
        tidy();
      }
      if (e.type === Blockly.Events.BLOCK_CREATE) tidy(); // dragged in
      if (e.isUiEvent || w.isDragging()) return;
      if (selected.current && !alive()) choose(null);
      report();
    });
    // A tap on a palette block adds it after the selected block; dragging works too.
    const palette = flyout.getWorkspace();
    palette.addChangeListener((e) => {
      if (e.type !== Blockly.Events.CLICK) return;
      const id = (e as Blockly.Events.Click).blockId;
      const block = id ? palette.getBlockById(id) : null;
      if (block) add(block.isShadow() ? block.getParent()! : block);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const node = Blockly.getFocusManager().getFocusedNode();
      if (!(node instanceof Blockly.BlockSvg) || !node.isInFlyout) return;
      e.preventDefault();
      e.stopPropagation();
      add(node);
    };
    el.addEventListener('keydown', onKey, true);
    const observer = new ResizeObserver(() => Blockly.svgResize(w));
    observer.observe(el);
    return () => {
      el.removeEventListener('keydown', onKey, true);
      observer.disconnect();
      ws.current = null;
      w.dispose();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    mark(id, kind = 'running') {
      const w = ws.current;
      if (!w) return;
      for (const el of host.current!.querySelectorAll('.rq-running, .rq-problem')) el.classList.remove('rq-running', 'rq-problem');
      const block = id ? w.getBlockById(id) : null;
      if (!block) return;
      block.getSvgRoot().classList.add(`rq-${kind}`);
      w.scrollBoundsIntoView(block.getBoundingRectangleWithoutChildren());
    },
    undo: () => ws.current?.undo(false),
    remove() {
      const block = alive();
      if (!block?.isDeletable() || block.isShadow()) return;
      const before = block.getPreviousBlock() ?? block.getParent();
      Blockly.Events.setGroup(true);
      block.dispose(true);
      Blockly.Events.setGroup(false);
      choose(before as Blockly.BlockSvg | null);
      play('drop');
    },
    compile: () => compilePro(ws.current!),
  }));

  return (
    <>
      <div ref={host} className="blocks pro" />
      {question && <Ask {...question} close={() => setQuestion(null)} />}
    </>
  );
}

/** Asks for a name, for example for a new variable. */
function Ask({ message, value, done, close }: NonNullable<Question> & { close: () => void }) {
  const [text, setText] = useState(value);
  const answer = (a: string | null) => {
    close();
    done(a);
  };
  // Names become Python names, so spaces turn into "_".
  const clean = text.trim().replace(/\W+/g, '_');
  return (
    <Modal label={message} onClose={() => answer(null)}>
      <form onSubmit={(e) => { e.preventDefault(); if (clean) answer(clean); }}>
        <label className="ask">{message}<input value={text} maxLength={20} autoFocus autoComplete="off" onChange={(e) => setText(e.target.value)} /></label>
        <div className="row">
          <button type="button" className="btn" onClick={() => answer(null)}>{t('settings.cancel')}</button>
          <button className="btn primary" disabled={!clean}>{t('course.ok')}</button>
        </div>
      </form>
    </Modal>
  );
}
