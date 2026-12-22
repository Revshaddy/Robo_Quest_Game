import type * as Blockly from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { ACTIONS, SENSORS } from '../engine/missionSchema';

// Python for every block. The simulator runs JavaScript made from the same blocks; a test keeps the two equal.
export const py = pythonGenerator;
py.INDENT = '    ';
py.addReservedWords('robot');

const body = (b: Blockly.Block, name: string) => py.statementToCode(b, name) || `${py.INDENT}pass\n`;
const value = (b: Blockly.Block, name: string, order: number = Order.NONE) => py.valueToCode(b, name, order) || '___';

py.forBlock.rq_start = () => '';
for (const c of ACTIONS) py.forBlock[`rq_${c}`] = () => `robot.${c}()\n`;
for (const c of SENSORS) {
  py.forBlock[`rq_${c}`] = (b) => {
    if (c === 'touching') return [`robot.touching()`, Order.FUNCTION_CALL];
    if (c === 'distance') return [`robot.distance() ${b.getFieldValue('OP')} ${b.getFieldValue('N')}`, Order.RELATIONAL];
    return [`robot.color() == '${b.getFieldValue('COLOR')}'`, Order.RELATIONAL];
  };
}
let depth = 0;
const loop = (b: Blockly.Block, times: string, input: string) => {
  const name = ['i', 'j', 'k'][depth] ?? `i${depth}`;
  depth++;
  const inner = body(b, input);
  depth--;
  return `for ${name} in range(${times}):\n${inner}`;
};
py.forBlock.rq_repeat = (b) => loop(b, b.getFieldValue('N'), 'DO');
py.forBlock.rq_until = (b) => `while not ${value(b, 'COND', Order.LOGICAL_NOT)}:\n${body(b, 'DO')}`;
py.forBlock.rq_if = (b) => `if ${value(b, 'COND')}:\n${body(b, 'DO')}`;
py.forBlock.rq_if_else = (b) => `if ${value(b, 'COND')}:\n${body(b, 'DO')}else:\n${body(b, 'ELSE')}`;

// Blockly's own Python is written to be very careful. These versions read the way people write it.
py.forBlock.controls_repeat_ext = (b) => loop(b, value(b, 'TIMES'), 'DO');
py.forBlock.controls_whileUntil = (b) => `while ${b.getFieldValue('MODE') === 'UNTIL' ? `not ${value(b, 'BOOL', Order.LOGICAL_NOT)}` : value(b, 'BOOL')}:\n${body(b, 'DO')}`;
py.forBlock.math_change = (b, g) => {
  const name = g.getVariableName(b.getFieldValue('VAR'));
  return `${name} = ${name} + ${value(b, 'DELTA', Order.ADDITIVE)}\n`;
};
py.forBlock.procedures_defnoreturn = (b, g) => {
  const inner = b.getInputTargetBlock('STACK')?.getDescendants(false) ?? [];
  const changed = new Set(inner.filter((d) => d.type === 'variables_set' || d.type === 'math_change').map((d) => g.getVariableName(d.getFieldValue('VAR'))));
  const name = g.getProcedureName(b.getFieldValue('NAME'));
  const globals = changed.size ? `${g.INDENT}global ${[...changed].join(', ')}\n` : '';
  // the "%" keeps definitions separate from imports, as Blockly's own generator does
  (g as unknown as { definitions_: Record<string, string> }).definitions_[`%${name}`] = g.scrub_(b, `def ${name}():\n${globals}${body(b, 'STACK')}`);
  return null;
};

export interface PythonText {
  text: string;
  /** line number of each block that has its own line */
  lines: Map<string, number>;
}
/** The whole program: functions first, then the blocks under the start flag. */
export function pythonFor(ws: Blockly.Workspace, start: Blockly.Block | undefined): PythonText {
  const lines = new Map<string, number>();
  if (!start) return { text: '', lines };
  py.STATEMENT_PREFIX = '#@%1\n'; // marks the line of each block; taken out again below
  py.init(ws);
  depth = 0;
  for (const b of ws.getTopBlocks(true)) if (b.type === 'procedures_defnoreturn') py.blockToCode(b);
  const main = py.blockToCode(start) as string;
  const marked = `${py
    .finish(main)
    .replace(/^\w+ = None\n/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
  const text: string[] = [];
  for (const line of marked.split('\n')) {
    const id = /^\s*#@'(.*)'$/.exec(line)?.[1]?.replace(/\\(.)/g, '$1');
    if (id === undefined) text.push(line);
    else if (!lines.has(id)) lines.set(id, text.length + 1);
  }
  return { text: text.join('\n'), lines };
}
