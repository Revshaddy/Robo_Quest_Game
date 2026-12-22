import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { javascriptGenerator as js, Order } from 'blockly/javascript';
import { Order as PyOrder } from 'blockly/python';
import { t } from '../i18n';
import type { Course, CourseCommand } from '../engine/course';
import { START, setWords } from './blocks';
import { BLOCK_ICONS } from './icons';
import { py, pythonFor } from './python';

// Blocks for Worlds 5–6. They fit together like Python: numbers and questions plug into gaps.
type BlockState = Blockly.serialization.blocks.State;
type ProCommand = Extract<CourseCommand, 'drive_cm' | 'turn_deg' | 'wait' | 'distance' | 'light' | 'heading' | 'touching' | 'color' | 'pick_up' | 'drop'>;
const WITH_NUMBER: Partial<Record<CourseCommand, number>> = { drive_cm: 50, turn_deg: 90, wait: 1 };
const NUMBERS: CourseCommand[] = ['distance', 'light', 'heading'];
const typeOf = (c: CourseCommand) => (c === 'color' || c === 'touching' || c === 'pick_up' || c === 'drop' ? `rq_${c}` : `bot_${c}`);

for (const c of ['drive_cm', 'turn_deg', 'wait', ...NUMBERS] as ProCommand[]) {
  const numbered = c in WITH_NUMBER;
  Blockly.Blocks[`bot_${c}`] = {
    init(this: Blockly.Block) {
      this.jsonInit({
        message0: `%1 ${t(`word.${c === 'distance' ? 'distance_cm' : c}`, { 1: '%2' })}`,
        args0: [{ type: 'field_image', src: BLOCK_ICONS[c], width: 26, height: 26, alt: t(`block.${c}`) }, ...(numbered ? [{ type: 'input_value', name: 'VALUE', check: 'Number' }] : [])],
        tooltip: t(`block.${c}`),
        inputsInline: true,
        ...(numbered ? { previousStatement: null, nextStatement: null, style: c === 'turn_deg' ? 'turn' : 'drive' } : { output: 'Number', style: 'sensor' }),
      });
    },
  };
  js.forBlock[`bot_${c}`] = (b, g) => {
    const at = `__at('${b.id.replace(/['\\]/g, '\\$&')}')`;
    return numbered ? `robot.${c}(${g.valueToCode(b, 'VALUE', Order.NONE) || '__gap()'});\n` : [`(${at}, robot.${c}())`, Order.ATOMIC];
  };
  py.forBlock[`bot_${c}`] = (b, g) => (numbered ? `robot.${c}(${g.valueToCode(b, 'VALUE', PyOrder.NONE) || '___'})\n` : [`robot.${c}()`, PyOrder.FUNCTION_CALL]);
}

// These blocks have extra settings that the missions never use.
for (const type of ['controls_if', 'procedures_defnoreturn']) {
  const { init } = Blockly.Blocks[type]!;
  Blockly.Blocks[type]!.init = function (this: Blockly.Block) {
    init.call(this);
    this.setMutator(null as unknown as Blockly.icons.MutatorIcon);
  };
}
Blockly.Msg.PROCEDURES_DEFNORETURN_TITLE = t('word.define');

/** Runs the block's own generator, but an empty gap is reported instead of being guessed. */
for (const [type, inputs] of Object.entries({
  controls_repeat_ext: ['TIMES'], controls_whileUntil: ['BOOL'], controls_if: ['IF0'], variables_set: ['VALUE'], math_change: ['DELTA'],
  logic_compare: ['A', 'B'], logic_operation: ['A', 'B'], logic_negate: ['BOOL'], math_arithmetic: ['A', 'B'],
})) {
  const original = js.forBlock[type]!;
  js.forBlock[type] = (b, g) => {
    if (inputs.every((i) => !b.getInput(i) || b.getInputTargetBlock(i))) return original.call(g, b, g);
    return b.outputConnection ? ['__gap()', Order.ATOMIC] : '__gap();\n';
  };
}

const number = (n: number): { shadow: BlockState } => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const compare = { kind: 'block', type: 'logic_compare', fields: { OP: 'LT' }, inputs: { B: number(20) } };

/** Palette groups for a mission. Only what the mission teaches is shown. */
export function proToolbox(course: Course) {
  const has = (tool: Course['tools'][number]) => course.tools.includes(tool);
  const of = (list: CourseCommand[]) =>
    list.filter((c) => course.commands.includes(c)).map((c) => ({ kind: 'block', type: typeOf(c), ...(c in WITH_NUMBER && { inputs: { VALUE: number(WITH_NUMBER[c]!) } }) }));
  const group = (name: string, style: string, contents: object[]) => ({ kind: 'category', name: t(`group.${name}`), categorystyle: style, contents });
  return {
    kind: 'categoryToolbox',
    contents: [
      group('robot', 'drive', of(['drive_cm', 'turn_deg', 'wait', 'pick_up', 'drop'])),
      group('sensors', 'sensor', of(['distance', 'touching', 'light', 'color', 'heading'])),
      group('loops', 'loop', [
        ...(has('repeat') ? [{ kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: number(4) } }] : []),
        ...(has('while') ? [{ kind: 'block', type: 'controls_whileUntil' }] : []),
      ]),
      group('logic', 'logic_blocks', [
        ...(has('if') ? [{ kind: 'block', type: 'controls_if' }, { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }] : []),
        ...(has('if') || has('while') ? [compare] : []),
        ...(has('logic') ? [{ kind: 'block', type: 'logic_operation' }, { kind: 'block', type: 'logic_operation', fields: { OP: 'OR' } }, { kind: 'block', type: 'logic_negate' }] : []),
      ]),
      group('numbers', 'math_blocks', has('math') ? [{ kind: 'block', type: 'math_number', fields: { NUM: 10 } }, { kind: 'block', type: 'math_arithmetic', inputs: { A: number(1), B: number(1) } }] : []),
      ...(has('variables') ? [{ kind: 'category', name: t('group.variables'), categorystyle: 'variable_blocks', custom: 'QUEST_VARIABLES' }] : []),
      ...(has('functions') ? [{ kind: 'category', name: t('group.functions'), categorystyle: 'procedure_blocks', custom: 'QUEST_FUNCTIONS' }] : []),
    ].filter((g) => !('contents' in g) || g.contents.length),
  };
}

/** Lists that depend on what the player has made so far. */
export function addProCategories(ws: Blockly.WorkspaceSvg) {
  ws.registerToolboxCategoryCallback('QUEST_VARIABLES', () => {
    const vars = ws.getVariableMap().getAllVariables();
    const field = vars[0] && { VAR: { id: vars[0].getId() } };
    return [
      { kind: 'button', text: t('group.newVariable'), callbackkey: 'NEW_VARIABLE' },
      ...(field
        ? [
            { kind: 'block', type: 'variables_set', fields: field, inputs: { VALUE: number(20) } },
            { kind: 'block', type: 'math_change', fields: field, inputs: { DELTA: number(10) } },
            ...vars.map((v) => ({ kind: 'block', type: 'variables_get', fields: { VAR: { id: v.getId() } } })),
          ]
        : []),
    ] as Blockly.utils.toolbox.FlyoutItemInfoArray;
  });
  ws.registerButtonCallback('NEW_VARIABLE', () => Blockly.Variables.createVariableButtonHandler(ws));
  ws.registerToolboxCategoryCallback('QUEST_FUNCTIONS', () => {
    const made = ws.getBlocksByType('procedures_defnoreturn').map((b) => String(b.getFieldValue('NAME')));
    return [
      { kind: 'block', type: 'procedures_defnoreturn', fields: { NAME: 'my_move' } },
      ...made.map((name) => ({ kind: 'block', type: 'procedures_callnoreturn', extraState: { name } })),
    ] as Blockly.utils.toolbox.FlyoutItemInfoArray;
  });
}

export interface ProCompiled {
  code: string;
  python: string;
  lines: Map<string, number>;
  /** action blocks used; numbers and questions are free, as they share a line in Python */
  size: number;
  loose: number;
}
export function compilePro(ws: Blockly.Workspace): ProCompiled {
  const start = ws.getBlocksByType(START)[0];
  let code = '';
  if (start) {
    start.suppressPrefixSuffix = true;
    js.init(ws);
    for (const b of ws.getTopBlocks(true)) if (b.type === 'procedures_defnoreturn') js.blockToCode(b);
    code = js.finish(js.blockToCode(start) as string);
  }
  const tops = ws.getTopBlocks(false).filter((b) => !b.isInsertionMarker());
  const used = tops.filter((b) => b.type === START || b.type === 'procedures_defnoreturn');
  const size = used.flatMap((b) => b.getDescendants(false)).filter((b) => b.type !== START && !b.outputConnection && !b.isInsertionMarker()).length;
  const { text, lines } = pythonFor(ws, start);
  return { code, python: text, lines, size, loose: tops.length - used.length };
}

/** Adds a tapped palette block: actions go after the selected block, questions and numbers into its first gap. */
export function appendPro(ws: Blockly.WorkspaceSvg, from: Blockly.Block, selected: Blockly.Block | null): Blockly.BlockSvg {
  Blockly.Events.setGroup(true);
  try {
    const state = Blockly.serialization.blocks.save(from)!;
    delete state.id;
    const block = Blockly.serialization.blocks.append(state, ws, { recordUndo: true }) as Blockly.BlockSvg;
    const start = ws.getBlocksByType(START)[0]!;
    if (block.outputConnection) {
      const gap = [...(selected?.getDescendants(true) ?? []), ...start.getDescendants(true)]
        .flatMap((b) => (b.isShadow() ? [] : b.inputList))
        .map((i) => i.connection)
        .find((c) => c?.type === Blockly.ConnectionType.INPUT_VALUE && (!c.targetBlock() || (c.targetBlock()!.isShadow() && selected?.id === c.getSourceBlock().id)) && ws.connectionChecker.canConnect(c, block.outputConnection, false));
      if (gap) gap.connect(block.outputConnection);
    } else if (block.previousConnection) {
      let at = selected && !selected.outputConnection ? selected : null;
      for (let p = selected; !at && p; p = p.getParent()) if (!p.outputConnection) at = p;
      const inside = at?.inputList.find((i) => i.connection?.type === Blockly.NEXT_STATEMENT && !i.connection.targetBlock());
      if (inside) inside.connection!.connect(block.previousConnection);
      else {
        let last = at ?? start;
        if (at?.type === 'procedures_defnoreturn') last = at.getInputTargetBlock('STACK')!;
        if (!at || last !== at) while (last.getNextBlock()) last = last.getNextBlock()!;
        last.nextConnection?.connect(block.previousConnection);
      }
    } else block.moveBy(260, 24);
    return block;
  } finally {
    Blockly.Events.setGroup(false);
  }
}
export const useProBlocks = () => setWords(true);
