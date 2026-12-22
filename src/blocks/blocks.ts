import * as Blockly from 'blockly/core';
import * as En from 'blockly/msg/en';
import { javascriptGenerator, Order } from 'blockly/javascript';
import { ACTIONS, COLORS, CONTAINERS, REPEAT_MAX, SENSORS } from '../engine/missionSchema';
import type { Color, Command, Condition, Mission, Program, Stmt } from '../engine/types';
import { t } from '../i18n';
import { C } from '../ui/tokens';
import { BLOCK_ICONS } from './icons';
import { START } from './start';

Blockly.setLocale(En as unknown as Record<string, string>);

export { START };
const typeOf = (c: Command) => `rq_${c}`;
const commandOf = (type: string) => type.slice(3) as Command;
export const commandFromType = (type: string): Command | null => (type !== START && type.startsWith('rq_') ? commandOf(type) : null);

const has = <T extends string>(list: readonly T[], c: string): c is T => (list as readonly string[]).includes(c);
const isSensor = (b: Blockly.Block) => has(SENSORS, commandOf(b.type));
const isContainer = (b: Blockly.Block) => has(CONTAINERS, commandOf(b.type));

/** Worlds 1–2 use pictures only. Worlds 3–4 use words with a small picture. */
export const usesWords = (m: { world: number }) => m.world >= 3;
let words = false;
export const setWords = (on: boolean) => {
  words = on;
};

const SHAPES: Record<Color, string> = { red: '●', blue: '■', green: '▲' };
const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => [String(i + from), String(i + from)]);
const dropdown = (name: string, options: string[][]) => ({ type: 'field_dropdown', name, options });

/** Extra parts of each block, matched to {1}, {2}… in its text. */
const FIELDS: Partial<Record<Command, object[]>> = {
  repeat: [dropdown('N', numbers(2, REPEAT_MAX))],
  until: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
  if: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
  if_else: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
  distance: [dropdown('OP', [[t('word.less'), '<'], [t('word.more'), '>']]), dropdown('N', numbers(0, 9))],
  color: [dropdown('COLOR', COLORS.map((c) => [`${SHAPES[c]} ${t(`color.${c}`)}`, c]))],
};

function definition(c: Command | 'start') {
  const size = words ? 26 : 52;
  const image = { type: 'field_image', src: BLOCK_ICONS[c], width: size, height: size, alt: t(`block.${c}`) };
  const fields = c === 'start' ? [] : (FIELDS[c] ?? []);
  const label = words ? t(`word.${c}`, { 1: '{1}', 2: '{2}' }) : fields.map((_, i) => `{${i + 1}}`).join(' ');
  const base = {
    message0: `%1 ${label.replace(/\{(\d)\}/g, (_, n: string) => `%${Number(n) + 1}`)}`.trim(),
    args0: [image, ...fields],
    tooltip: t(`block.${c}`),
  };
  if (c === 'start') return { ...base, nextStatement: null, style: 'start' };
  if (has(SENSORS, c)) return { ...base, output: 'Boolean', style: 'sensor' };
  const flow = { previousStatement: null, nextStatement: null };
  if (has(CONTAINERS, c)) {
    return {
      ...base, ...flow, style: 'loop',
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      ...(c === 'if_else' && { message2: t('word.else'), message3: '%1', args3: [{ type: 'input_statement', name: 'ELSE' }] }),
    };
  }
  return { ...base, ...flow, style: c.startsWith('turn') ? 'turn' : c === 'pick_up' || c === 'drop' ? 'grip' : 'drive' };
}
for (const c of ['start', ...ACTIONS, ...SENSORS, ...CONTAINERS] as const) {
  Blockly.Blocks[`rq_${c}`] = {
    init(this: Blockly.Block) {
      this.jsonInit(definition(c));
    },
  };
}

const style = (colourPrimary: string) => ({ colourPrimary, colourSecondary: '#ffffff', colourTertiary: C.navy });
const makeTheme = (name: string, size: number) =>
  Blockly.Theme.defineTheme(name, {
    name,
    base: Blockly.Themes.Zelos,
    blockStyles: {
      start: { ...style(C.mist), hat: 'cap' },
      drive: style(C.teal),
      turn: style(C.amber),
      grip: style('#ffa57c'),
      loop: style('#8fbdf5'),
      sensor: style('#a4e8f6'),
      loop_blocks: style('#8fbdf5'),
      logic_blocks: style('#c5d3ff'),
      math_blocks: style('#ffd08a'),
      variable_blocks: style('#ffc7a8'),
      procedure_blocks: style('#b9ecd0'),
    },
    categoryStyles: Object.fromEntries(Object.entries({ drive: C.teal, sensor: C.cyan, loop: C.blue, logic_blocks: '#7f97ee', math_blocks: C.amber, variable_blocks: C.orange, procedure_blocks: '#35ad66' }).map(([k, colour]) => [k, { colour }])),
    componentStyles: { workspaceBackgroundColour: '#ffffff', flyoutBackgroundColour: C.mist, flyoutOpacity: 1, scrollbarColour: C.blue },
    fontStyle: { family: '"Baloo 2", sans-serif', weight: '700', size },
    startHats: false,
  });
const themes = { pictures: makeTheme('rq-pictures', 22), words: makeTheme('rq-words', 14) };
export const themeFor = (m: { world: number }) => (usesWords(m) ? themes.words : themes.pictures);

const js = javascriptGenerator;
js.STATEMENT_PREFIX = '__at(%1);\n';
js.addReservedWords('robot,__at,__gap');
js.forBlock[START] = () => '';
for (const c of ACTIONS) js.forBlock[typeOf(c)] = () => `robot.${c}();\n`;
const sensor = (c: (typeof SENSORS)[number], rest: (b: Blockly.Block) => string) => {
  js.forBlock[typeOf(c)] = (b) => [`(__at('${b.id.replace(/['\\]/g, '\\$&')}'), robot.${c}()${rest(b)})`, Order.ATOMIC];
};
sensor('touching', () => '');
sensor('distance', (b) => ` ${b.getFieldValue('OP')} ${b.getFieldValue('N')}`);
sensor('color', (b) => ` === '${b.getFieldValue('COLOR')}'`);
const cond = (b: Blockly.Block) => js.valueToCode(b, 'COND', Order.NONE) || '__gap()';
js.forBlock.rq_repeat = (b, g) => `for (let i = 0; i < ${Number(b.getFieldValue('N'))}; i++) {\n${g.statementToCode(b, 'DO')}}\n`;
js.forBlock.rq_until = (b, g) => `while (!(${cond(b)})) {\n${g.statementToCode(b, 'DO')}}\n`;
js.forBlock.rq_if = (b, g) => `if (${cond(b)}) {\n${g.statementToCode(b, 'DO')}}\n`;
js.forBlock.rq_if_else = (b, g) => `if (${cond(b)}) {\n${g.statementToCode(b, 'DO')}} else {\n${g.statementToCode(b, 'ELSE')}}\n`;

export const toolboxFor = (m: Mission) => ({
  kind: 'flyoutToolbox',
  contents: m.commands.map((c) => ({ kind: 'block', type: typeOf(c), ...(c === 'distance' && { fields: { N: '1' } }) })),
});

type BlockState = Blockly.serialization.blocks.State;

function conditionState(c: Condition): BlockState {
  if ('touching' in c) return { type: 'rq_touching' };
  if ('color' in c) return { type: 'rq_color', fields: { COLOR: c.color } };
  return { type: 'rq_distance', fields: { OP: c.distance, N: String(c.than) } };
}
function chain(program: Program): BlockState | undefined {
  return program.reduceRight<BlockState | undefined>((next, s) => ({ ...stmtState(s), ...(next && { next: { block: next } }) }), undefined);
}
function stmtState(s: Stmt): BlockState {
  if (typeof s === 'string') return { type: typeOf(s) };
  const inputs: Record<string, { block: BlockState }> = {};
  const put = (name: string, b?: BlockState) => b && (inputs[name] = { block: b });
  put('DO', chain(s.do));
  if ('repeat' in s) return { type: 'rq_repeat', fields: { N: String(s.repeat) }, inputs };
  const c = 'until' in s ? s.until : s.if;
  put('COND', c ? conditionState(c) : undefined);
  if ('until' in s) return { type: 'rq_until', inputs };
  if (s.else) put('ELSE', chain(s.else));
  return { type: s.else ? 'rq_if_else' : 'rq_if', inputs };
}

/** Turns a program into a saved Blockly workspace under the start flag. */
export function toWorkspace(program: Program): Record<string, unknown> {
  const first = chain(program);
  const start: BlockState = { type: START, x: 24, y: 24, deletable: false, movable: false, ...(first && { next: { block: first } }) };
  return { blocks: { languageVersion: 0, blocks: [start] } };
}

function readCondition(b: Blockly.Block): Condition | null {
  const c = b.getInputTargetBlock('COND');
  if (!c) return null;
  if (c.type === 'rq_touching') return { touching: true };
  if (c.type === 'rq_color') return { color: c.getFieldValue('COLOR') };
  return { distance: c.getFieldValue('OP'), than: Number(c.getFieldValue('N')) };
}
function read(first: Blockly.Block | null): Program {
  const out: Program = [];
  for (let b = first; b; b = b.getNextBlock()) {
    if (b.isInsertionMarker()) continue;
    const c = commandOf(b.type);
    const body = () => read(b!.getInputTargetBlock('DO'));
    if (c === 'repeat') out.push({ repeat: Number(b.getFieldValue('N')), do: body() });
    else if (c === 'until') out.push({ until: readCondition(b), do: body() });
    else if (c === 'if') out.push({ if: readCondition(b), do: body() });
    else if (c === 'if_else') out.push({ if: readCondition(b), do: body(), else: read(b.getInputTargetBlock('ELSE')) });
    else if (has(ACTIONS, c)) out.push(c);
  }
  return out;
}

/** Commands in the order they appear, top to bottom. Every block counts as one. */
export const flatten = (p: Program): Command[] =>
  p.flatMap((s): Command[] => {
    if (typeof s === 'string') return [s];
    if ('repeat' in s) return ['repeat', ...flatten(s.do)];
    const c = 'until' in s ? s.until : s.if;
    const question: Command[] = c ? ['touching' in c ? 'touching' : 'color' in c ? 'color' : 'distance'] : [];
    if ('until' in s) return ['until', ...question, ...flatten(s.do)];
    return [s.else ? 'if_else' : 'if', ...question, ...flatten(s.do), ...flatten(s.else ?? [])];
  });

export interface Compiled {
  code: string;
  /** the program joined to the start flag; only this runs */
  program: Program;
  count: number;
  loose: number;
}

export function compile(ws: Blockly.Workspace): Compiled {
  const start = ws.getBlocksByType(START)[0];
  const program = read(start?.getNextBlock() ?? null);
  let code = '';
  if (start) {
    start.suppressPrefixSuffix = true;
    js.init(ws);
    code = js.finish(js.blockToCode(start) as string);
  }
  const count = flatten(program).length;
  const all = ws.getAllBlocks(false).filter((b) => b.type !== START && !b.isInsertionMarker());
  return { code, program, count, loose: all.length - count };
}

/** Where the next tapped block will go: after a block, or inside a loop. */
export interface Cursor {
  id: string;
  inside: boolean;
  /** the question block that was tapped; building goes on inside the loop that asks it */
  question?: string;
}

export function cursorFor(b: Blockly.Block): Cursor {
  const asker = isSensor(b) ? b.getParent() : null;
  return asker ? { id: asker.id, inside: true, question: b.id } : { id: b.id, inside: isContainer(b) };
}

/** The loop or "if" that the cursor is in, if any. */
export function enclosing(ws: Blockly.Workspace, cursor: Cursor | null): Blockly.Block | null {
  const b = cursor && ws.getBlockById(cursor.id);
  return b ? (cursor.inside ? b : b.getSurroundParent()) : null;
}

const lastIn = (b: Blockly.Block | null) => {
  while (b?.getNextBlock()) b = b.getNextBlock();
  return b;
};

/** Adds a tapped palette block at the cursor. Returns null when a question block has no gap to fill. */
export function append(ws: Blockly.WorkspaceSvg, from: Blockly.Block, cursor: Cursor | null): Blockly.BlockSvg | null {
  const { type } = from;
  const start = ws.getBlocksByType(START)[0]!;
  const joined = (b: Blockly.Block | null) => b?.getRootBlock() === start;
  let at = cursor && ws.getBlockById(cursor.id);
  if (!joined(at)) at = null;

  let target: Blockly.Connection | null = null;
  if (has(SENSORS, type.slice(3))) {
    const gaps = start.getDescendants(true).filter((b) => b.getInput('COND') && !b.getInputTargetBlock('COND'));
    target = (gaps.find((b) => b === at) ?? gaps[0])?.getInput('COND')!.connection ?? null;
    if (!target) return null;
  } else if (at && cursor!.inside) {
    const name = at.getInput('ELSE') && at.getInputTargetBlock('DO') && !at.getInputTargetBlock('ELSE') ? 'ELSE' : 'DO';
    target = lastIn(at.getInputTargetBlock(name))?.nextConnection ?? at.getInput(name)!.connection;
  } else {
    if (at && isSensor(at)) at = at.getParent();
    target = (at ?? lastIn(start))!.nextConnection;
  }

  Blockly.Events.setGroup(true);
  try {
    const block = ws.newBlock(type);
    for (const input of from.inputList) for (const f of input.fieldRow) if (f.name) block.setFieldValue(f.getValue(), f.name);
    block.initSvg();
    block.render();
    target!.connect((block.outputConnection ?? block.previousConnection)!);
    return block;
  } finally {
    Blockly.Events.setGroup(false);
  }
}
