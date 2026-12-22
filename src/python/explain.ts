import type { CodeError } from '../engine/course';
import { t } from '../i18n';

/** Known messages from Python, and what they mean in plain words. The first match wins. */
const SYNTAX: [RegExp, string][] = [
  [/expected ':'/, 'colon'],
  [/was never closed/, 'open'],
  [/unmatched|does not match opening/, 'close'],
  [/unterminated.*string/, 'quote'],
  [/instead of '='|cannot assign to/, 'equals'],
];
const TYPES: [RegExp, string][] = [
  [/needs a number/, 'number'],
  [/needs \d+ value|positional argument/, 'count'],
  [/NoneType/, 'none'],
  [/not callable/, 'call'],
  [/can only concatenate|unsupported operand|not supported between/, 'mix'],
];
const NAMED = ['IndexError', 'KeyError', 'ZeroDivisionError', 'ValueError', 'ImportError', 'ModuleNotFoundError', 'RecursionError', 'UnboundLocalError', 'MemoryError'];

/** One friendly sentence with the line number. Python's own message can still be opened below it. */
export function explain(e: CodeError, commands: readonly string[]): string {
  const values = { line: e.line ?? 1, name: e.name ?? '', better: e.suggestion ?? '' };
  const say = (key: string) => t(`python.${key}`, values);
  const find = (list: [RegExp, string][]) => list.find(([r]) => r.test(e.message))?.[1];
  switch (e.type) {
    case 'SyntaxError': return say(`syntax.${find(SYNTAX) ?? 'other'}`);
    case 'IndentationError':
    case 'TabError': return say(/expected an indented/.test(e.message) ? 'indent.missing' : 'indent.extra');
    case 'NameError':
      if (e.name && commands.includes(e.name)) return say('name.robot');
      return say(e.suggestion ? 'name.close' : 'name.other');
    case 'AttributeError': return say(e.suggestion ? 'attribute.close' : 'attribute.other');
    case 'TypeError': return say(`type.${find(TYPES) ?? 'other'}`);
    default: return say(NAMED.includes(e.type) ? e.type : 'other');
  }
}
