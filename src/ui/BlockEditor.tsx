import * as Blockly from 'blockly/core';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { play } from '../audio/sound';
import { speak } from '../audio/speech';
import {
  append, commandFromType, compile, cursorFor, enclosing, flatten, setWords, START, themeFor, toolboxFor, toWorkspace, usesWords, type Compiled, type Cursor,
} from '../blocks/blocks';
import type { Command, Mission } from '../engine/types';
import { t } from '../i18n';

export interface EditorHandle {
  /** Marks one block as running or as the place where something went wrong. */
  mark(id: string | null, kind?: 'running' | 'problem'): void;
  undo(): void;
  compile(): Compiled;
  /** Removes the selected block; the blocks after it move up. */
  remove(): void;
  /** The next tapped block will go after the current loop. */
  leaveLoop(): void;
  /** Screen position of a palette block or of a loop's number, for the pointing hand. */
  spot(what: Command | 'number'): DOMRect | null;
}

export interface CursorState {
  selected: boolean;
  inLoop: boolean;
}

/** Height of one block at normal size, in pixels. */
const BLOCK_HEIGHT = { pictures: 69, words: 52 };

interface Props {
  ref: Ref<EditorHandle>;
  mission: Mission;
  saved?: Record<string, unknown>;
  onChange: (c: Compiled, program: Record<string, unknown>) => void;
  onCursor: (s: CursorState) => void;
  /** a question block was tapped but there is no gap for it */
  onNoGap: () => void;
}

export function BlockEditor({ ref, mission, saved, onChange, onCursor, onNoGap }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const cursor = useRef<Cursor | null>(null);
  const call = useRef({ onChange, onCursor, onNoGap });
  call.current = { onChange, onCursor, onNoGap };

  function setCursor(next: Cursor | null) {
    const w = ws.current;
    if (!w) return;
    const block = next && w.getBlockById(next.id);
    cursor.current = block ? next : null;
    for (const el of host.current!.querySelectorAll('.rq-after, .rq-inside')) el.classList.remove('rq-after', 'rq-inside');
    if (block && block.type !== START) block.getSvgRoot().classList.add(next!.inside ? 'rq-inside' : 'rq-after');
    call.current.onCursor({ selected: !!block?.isDeletable(), inLoop: !!enclosing(w, cursor.current) });
  }

  useEffect(() => {
    // Bigger blocks when the program is short; smaller ones so long programs still fit.
    const words = usesWords(mission);
    setWords(words);
    const longest = Math.max(mission.stars.maxBlocks, flatten(mission.starter ?? []).length);
    const fits = host.current!.clientHeight / ((longest + 1.6) * BLOCK_HEIGHT[words ? 'words' : 'pictures']);
    const startScale = words ? Math.min(1, Math.max(0.74, Math.min(fits, host.current!.clientWidth / 760))) : Math.min(1.2, Math.max(0.68, fits));
    Blockly.Scrollbar.scrollbarThickness = 12;
    const w = Blockly.inject(host.current!, {
      renderer: 'zelos',
      theme: themeFor(mission),
      toolbox: toolboxFor(mission),
      media: './blockly-media/',
      sounds: false,
      trashcan: true,
      comments: false,
      collapse: false,
      disable: false,
      zoom: { controls: false, wheel: false, pinch: true, startScale, minScale: 0.5, maxScale: 1.4 },
      move: { scrollbars: true, drag: true, wheel: true },
    });
    ws.current = w;

    const starter = toWorkspace(mission.starter ?? []);
    try {
      Blockly.serialization.workspaces.load(saved ?? starter, w);
      if (w.getBlocksByType('rq_start').length !== 1) throw new Error('no start');
    } catch {
      Blockly.serialization.workspaces.load(starter, w);
    }
    w.clearUndo();
    const report = () => call.current.onChange(compile(w), Blockly.serialization.workspaces.save(w));
    report();

    const add = (from: Blockly.Block) => {
      const command = commandFromType(from.type);
      if (!command) return;
      const old = cursor.current;
      const block = append(w, from, old);
      if (!block) {
        play('bump');
        call.current.onNoGap();
        return;
      }
      // Loops stay open for the next block. Otherwise keep adding where the player was working.
      const next = cursorFor(block);
      if (next.inside || (old && !block.outputConnection)) setCursor(next);
      else if (block.outputConnection) setCursor({ id: block.getParent()!.id, inside: true });
      Blockly.renderManagement.finishQueuedRenders().then(() => !block.isDisposed() && w.scrollBoundsIntoView(block.getBoundingRectangleWithoutChildren()));
      play('tap');
      speak(t(`block.${command}`));
    };

    w.addChangeListener((e) => {
      if (e.type === Blockly.Events.SELECTED) {
        const id = (e as Blockly.Events.Selected).newElementId;
        const block = id ? w.getBlockById(id) : null;
        if (block) setCursor(block.type === START ? null : cursorFor(block));
      } else if (e.type === Blockly.Events.CLICK && (e as Blockly.Events.Click).targetType === 'workspace') setCursor(null);
      if (e.isUiEvent || w.isDragging()) return;
      if (cursor.current && !w.getBlockById(cursor.current.id)) setCursor(null);
      report();
    });
    // Tapping a palette block adds it to the end of the program.
    const palette = w.getFlyout()!.getWorkspace();
    palette.addChangeListener((e) => {
      if (e.type !== Blockly.Events.CLICK) return;
      const click = e as Blockly.Events.Click;
      const block = click.blockId ? palette.getBlockById(click.blockId) : null;
      if (block) add(block);
    });

    // Enter or Space on a palette block does the same as a tap. (Blockly would start "move mode".)
    const el = host.current!;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const node = Blockly.getFocusManager().getFocusedNode();
      if (!(node instanceof Blockly.BlockSvg) || !node.isInFlyout) return;
      e.preventDefault();
      e.stopPropagation();
      add(node);
    };
    el.addEventListener('keydown', onKey, true);

    // The hollow middle of a loop is not part of its shape, but tapping there should still add the loop.
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onHollow = (e: MouseEvent) => {
      if (!(e.target as Element).classList.contains('blocklyFlyoutBackground') || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
      const block = palette.getTopBlocks(false).find((b) => {
        const r = b.getSvgRoot().getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (block) add(block);
    };
    el.addEventListener('pointerdown', onDown, true);
    el.addEventListener('click', onHollow);

    const observer = new ResizeObserver(() => Blockly.svgResize(w));
    observer.observe(host.current!);
    return () => {
      el.removeEventListener('keydown', onKey, true);
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('click', onHollow);
      observer.disconnect();
      ws.current = null;
      w.dispose();
    };
    // The editor is rebuilt only when the mission changes (see `key` in MissionScreen).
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
      const at = cursor.current;
      const block = at && ws.current?.getBlockById(at.question ?? at.id);
      if (!block?.isDeletable()) return;
      // Put the cursor just before the gap, so the next tapped block fills it.
      const before = block.getPreviousBlock();
      const next = at!.question ? { id: at!.id, inside: true } : before && { id: before.id, inside: before === block.getSurroundParent() };
      Blockly.Events.setGroup(true);
      block.dispose(true);
      Blockly.Events.setGroup(false);
      setCursor(next);
      play('drop');
    },
    leaveLoop() {
      const loop = ws.current && enclosing(ws.current, cursor.current);
      if (!loop) return;
      // Leaving the first part of an "if … else" leads to the "else" part while that is still empty.
      const toElse = cursor.current!.id !== loop.id && !!loop.getInput('ELSE') && !loop.getInputTargetBlock('ELSE');
      setCursor({ id: loop.id, inside: toElse });
    },
    compile: () => compile(ws.current!),
    spot: (what) =>
      host.current
        ?.querySelector(what === 'number' ? '.rq_start .rq_repeat .blocklyDropdownField, .rq_start .rq_repeat .blocklyField:not(.blocklyImageField)' : `.blocklyFlyout .rq_${what}`)
        ?.getBoundingClientRect() ?? null,
  }));

  return <div ref={host} className="blocks" />;
}
