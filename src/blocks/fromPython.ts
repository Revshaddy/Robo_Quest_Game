import type * as Blockly from 'blockly/core';
import { START } from './start';

// Turns simple Python into blocks, so block missions can be written as Python in the mission files.
// It understands exactly what the blocks can say: robot commands, for/while/if, and/or/not, variables and functions without values.
type BlockState = Blockly.serialization.blocks.State;
type Input = { block?: BlockState; shadow?: BlockState };
interface Line { indent: number; text: string; n: number }

const COMPARE: Record<string, string> = { '<': 'LT', '>': 'GT', '<=': 'LTE', '>=': 'GTE', '==': 'EQ', '!=': 'NEQ' };
const MATH: Record<string, string> = { '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE' };

export function fromPython(source: string): Record<string, unknown> {
  const names = new Map<string, string>();
  const variable = (name: string) => {
    if (!names.has(name)) names.set(name, `var-${name}`);
    return { id: names.get(name)! };
  };
  const lines: Line[] = source
    .split('\n')
    .map((raw, i) => ({ indent: raw.length - raw.trimStart().length, text: raw.replace(/#.*$/, '').trim(), n: i + 1 }))
    .filter((l) => l.text);
  let at = 0;
  const fail = (l: Line | undefined, why: string): never => {
    throw new Error(`Line ${l?.n}: ${why} (${l?.text})`);
  };

  function expression(text: string, line: Line): Input {
    const tokens = text.match(/robot\.\w+\(\)|\d+\.?\d*|'[^']*'|"[^"]*"|[<>=!]=|[-+*/()<>]|\w+/g) ?? [];
    let i = 0;
    const eat = (t: string) => (tokens[i] === t ? !!++i : false);
    const block = (type: string, fields: object, inputs: Record<string, Input> = {}): Input => ({ block: { type, fields: fields as Record<string, unknown>, inputs: inputs as BlockState['inputs'] } });
    const or = (): Input => {
      let a = and();
      while (eat('or')) a = block('logic_operation', { OP: 'OR' }, { A: a, B: and() });
      return a;
    };
    const and = (): Input => {
      let a = not();
      while (eat('and')) a = block('logic_operation', { OP: 'AND' }, { A: a, B: not() });
      return a;
    };
    const not = (): Input => (eat('not') ? block('logic_negate', {}, { BOOL: not() }) : comparison());
    const comparison = (): Input => {
      if (tokens[i] === 'robot.color()' && tokens[i + 1] === '==') {
        i += 3;
        return block('rq_color', { COLOR: tokens[i - 1]!.slice(1, -1) });
      }
      const a = sum();
      const op = COMPARE[tokens[i] ?? ''];
      if (!op) return a;
      i++;
      return block('logic_compare', { OP: op }, { A: a, B: sum() });
    };
    const chain = (next: () => Input, ops: string[]) => () => {
      let a = next();
      while (ops.includes(tokens[i] ?? '')) a = block('math_arithmetic', { OP: MATH[tokens[i++]!] }, { A: a, B: next() });
      return a;
    };
    const atom = (): Input => {
      const t = tokens[i++];
      if (t === undefined) return fail(line, 'something is missing');
      if (t === '(') {
        const inner = or();
        if (!eat(')')) fail(line, 'missing )');
        return inner;
      }
      if (t === '-') return { shadow: { type: 'math_number', fields: { NUM: -Number(tokens[i++]) } } };
      if (/^\d/.test(t)) return { shadow: { type: 'math_number', fields: { NUM: Number(t) } } };
      const sensor = /^robot\.(\w+)\(\)$/.exec(t)?.[1];
      if (sensor) return block(sensor === 'touching' ? 'rq_touching' : `bot_${sensor}`, {});
      return block('variables_get', { VAR: variable(t) });
    };
    const product = chain(atom, ['*', '/']);
    const sum = chain(product, ['+', '-']);
    const result = or();
    if (i < tokens.length) fail(line, `did not understand "${tokens[i]}"`);
    return result;
  }

  function body(indent: number): BlockState | undefined {
    const first = lines[at];
    if (!first || first.indent <= indent) return fail(first ?? lines.at(-1), 'expected indented lines');
    return statements(first.indent);
  }
  function statements(indent: number): BlockState | undefined {
    const list: BlockState[] = [];
    while (lines[at] && lines[at]!.indent === indent && !/^(else:|def )/.test(lines[at]!.text)) {
      const s = statement(lines[at++]!, indent);
      if (s) list.push(s);
    }
    if (lines[at] && lines[at]!.indent > indent) fail(lines[at], 'unexpected indent');
    return list.reduceRight<BlockState | undefined>((next, s) => ({ ...s, ...(next && { next: { block: next } }) }), undefined);
  }
  const put = (inputs: Record<string, Input | undefined>) => Object.fromEntries(Object.entries(inputs).filter(([, v]) => v && (v.block || v.shadow))) as BlockState['inputs'];

  function statement(line: Line, indent: number): BlockState | null {
    const { text } = line;
    let m: RegExpExecArray | null;
    if (text === 'pass' || text.startsWith('global ')) return null;
    if ((m = /^for \w+ in range\((.+)\):$/.exec(text))) return { type: 'controls_repeat_ext', inputs: put({ TIMES: expression(m[1]!, line), DO: { block: body(indent) } }) };
    if ((m = /^while (.+):$/.exec(text))) return { type: 'controls_whileUntil', fields: { MODE: 'WHILE' }, inputs: put({ BOOL: expression(m[1]!, line), DO: { block: body(indent) } }) };
    if ((m = /^if (.+):$/.exec(text))) {
      const inputs: Record<string, Input | undefined> = { IF0: expression(m[1]!, line), DO0: { block: body(indent) } };
      const other = lines[at]?.text === 'else:' && lines[at]!.indent === indent;
      if (other) {
        at++;
        inputs.ELSE = { block: body(indent) };
      }
      return { type: 'controls_if', ...(other && { extraState: { hasElse: true } }), inputs: put(inputs) };
    }
    if ((m = /^robot\.(\w+)\((.*)\)$/.exec(text))) {
      return m[2] ? { type: `bot_${m[1]}`, inputs: put({ VALUE: expression(m[2], line) }) } : { type: `rq_${m[1]}` };
    }
    if ((m = /^(\w+)\(\)$/.exec(text))) return { type: 'procedures_callnoreturn', extraState: { name: m[1] } };
    if ((m = /^(\w+) = \1 \+ (.+)$/.exec(text))) return { type: 'math_change', fields: { VAR: variable(m[1]!) }, inputs: put({ DELTA: expression(m[2]!, line) }) };
    if ((m = /^(\w+) = (.+)$/.exec(text))) return { type: 'variables_set', fields: { VAR: variable(m[1]!) }, inputs: put({ VALUE: expression(m[2]!, line) }) };
    return fail(line, 'there is no block for this');
  }

  const functions: BlockState[] = [];
  let main: BlockState | undefined;
  while (at < lines.length) {
    const def = /^def (\w+)\(\):$/.exec(lines[at]!.text);
    if (def) {
      at++;
      functions.push({ type: 'procedures_defnoreturn', x: 330, y: 24 + functions.length * 230, fields: { NAME: def[1] }, inputs: put({ STACK: { block: body(0) } }) });
    } else if (main) fail(lines[at], 'put functions before the main program');
    else main = statements(0);
  }
  const start: BlockState = { type: START, x: 24, y: 24, deletable: false, movable: false, ...(main && { next: { block: main } }) };
  return { variables: [...names].map(([name, id]) => ({ name, id })), blocks: { languageVersion: 0, blocks: [start, ...functions] } };
}
