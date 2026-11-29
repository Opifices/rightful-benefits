/**
 * A three-valued (Kleene) interpreter for the subset of JsonLogic that rule packs use.
 *
 * Missing facts are not false: they are unknown, and unknown propagates through
 * arithmetic and comparisons. `and` is false as soon as one operand is definitely
 * false; `or` is true as soon as one operand is definitely true. This is what lets
 * the engine say "pending" instead of wrongly excluding a family.
 *
 * Logical operators return booleans (standard JsonLogic returns the deciding operand);
 * everything else matches json-logic-js when all facts are known, which the tests check.
 */
export type Tri = { known: true; value: unknown } | { known: false; missing: string[] };

export class RuleSyntaxError extends Error {
  override name = 'RuleSyntaxError';
}

export const SUPPORTED_OPERATORS = [
  'var', '==', '===', '!=', '!==', '<', '<=', '>', '>=',
  'and', 'or', '!', '!!', 'if', '+', '-', '*', '/', 'min', 'max', 'in', 'cents',
] as const;

type Operator = (typeof SUPPORTED_OPERATORS)[number];
type Data = Readonly<Record<string, unknown>>;

const known = (value: unknown): Tri => ({ known: true, value });
const unknown = (missing: readonly string[]): Tri => ({ known: false, missing: [...new Set(missing)] });

const isOperator = (op: string): op is Operator => (SUPPORTED_OPERATORS as readonly string[]).includes(op);

const asOperation = (logic: unknown): [string, unknown[]] | null => {
  if (logic === null || typeof logic !== 'object' || Array.isArray(logic)) return null;
  const entries = Object.entries(logic);
  if (entries.length !== 1) throw new RuleSyntaxError('An expression must have exactly one operator');
  const [op, raw] = entries[0]!;
  return [op, Array.isArray(raw) ? raw : [raw]];
};

const truthy = (value: unknown): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

const lookup = (data: Data, path: string): unknown => {
  if (path === '') return data;
  if (Object.hasOwn(data, path)) return data[path];
  let current: unknown = data;
  for (const segment of path.split('.')) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current,segment)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
};

/* eslint-disable eqeqeq -- JsonLogic defines == and != as loose equality. */
const applyStrict = (op: Operator, args: unknown[]): unknown => {
  const n = (i: number) => { const x = args[i]; if (typeof x !== 'number' || !Number.isFinite(x)) throw new RuleSyntaxError('Expected finite numeric operand'); return x; };
  if (['<','<=','>','>=','+','-','*','/','min','max','cents'].includes(op)) args.forEach((_,i)=>n(i));
  switch (op) {
    case '==': return args[0] == args[1];
    case '===': return args[0] === args[1];
    case '!=': return args[0] != args[1];
    case '!==': return args[0] !== args[1];
    case '<': return args.length === 3 ? n(0) < n(1) && n(1) < n(2) : n(0) < n(1);
    case '<=': return args.length === 3 ? n(0) <= n(1) && n(1) <= n(2) : n(0) <= n(1);
    case '>': return n(0) > n(1);
    case '>=': return n(0) >= n(1);
    case '+': return args.reduce<number>((sum, a) => sum + Number(a), 0);
    case '*': return args.reduce<number>((product, a) => product * Number(a), 1);
    case '-': return args.length === 1 ? -n(0) : n(0) - n(1);
    case '/': if (n(1) === 0) throw new RuleSyntaxError('Division by zero'); return n(0) / n(1);
    case 'cents': { const v = Math.round(n(0) * 100); if (!Number.isSafeInteger(v)) throw new RuleSyntaxError('Unsafe monetary amount'); return v; }
    case 'min': return Math.min(...args.map(Number));
    case 'max': return Math.max(...args.map(Number));
    case 'in': {
      const haystack = args[1];
      if (typeof haystack === 'string') return haystack.includes(String(args[0]));
      return Array.isArray(haystack) && haystack.includes(args[0]);
    }
    default: throw new RuleSyntaxError(`Operator "${op}" is not a strict operator`);
  }
};
/* eslint-enable eqeqeq */

const evaluateAll = (items: readonly unknown[], data: Data): Tri => {
  const values: unknown[] = [];
  const missing: string[] = [];
  for (const item of items) {
    const result = evaluateTri(item, data);
    if (result.known) values.push(result.value);
    else missing.push(...result.missing);
  }
  return missing.length > 0 ? unknown(missing) : known(values);
};

const evaluateVar = (args: unknown[], data: Data): Tri => {
  const path = String(args[0] ?? '');
  const value = lookup(data, path);
  if (value !== undefined && value !== null) return known(value);
  return args.length > 1 ? evaluateTri(args[1], data) : unknown([path]);
};

const evaluateJunction = (args: unknown[], data: Data, decisive: boolean): Tri => {
  const missing: string[] = [];
  for (const arg of args) {
    const result = evaluateTri(arg, data);
    if (!result.known) missing.push(...result.missing);
    else if (truthy(result.value) === decisive) return known(decisive);
  }
  return missing.length > 0 ? unknown(missing) : known(!decisive);
};

const evaluateIf = (args: unknown[], data: Data): Tri => {
  let i = 0;
  for (; i + 1 < args.length; i += 2) {
    const condition = evaluateTri(args[i], data);
    if (!condition.known) return condition;
    if (truthy(condition.value)) return evaluateTri(args[i + 1], data);
  }
  return i < args.length ? evaluateTri(args[i], data) : known(null);
};

export const evaluateTri = (logic: unknown, data: Data): Tri => {
  if (Array.isArray(logic)) return evaluateAll(logic, data);
  const operation = asOperation(logic);
  if (!operation) return known(logic);
  const [op, args] = operation;
  if (!isOperator(op)) throw new RuleSyntaxError(`Unsupported operator "${op}"`);
  checkArity(op,args);
  switch (op) {
    case 'var': return evaluateVar(args, data);
    case 'and': return evaluateJunction(args, data, false);
    case 'or': return evaluateJunction(args, data, true);
    case 'if': return evaluateIf(args, data);
    case '!': {
      const result = evaluateTri(args[0], data);
      return result.known ? known(!truthy(result.value)) : result;
    }
    case '!!': {
      const result = evaluateTri(args[0], data);
      return result.known ? known(truthy(result.value)) : result;
    }
    default: {
      const evaluated = evaluateAll(args, data);
      if (!evaluated.known) return evaluated;
      const value = applyStrict(op, evaluated.value as unknown[]);
      if (typeof value === 'number' && !Number.isFinite(value)) throw new RuleSyntaxError('Non-finite result');
      return known(value);
    }
  }
};

const walk = (logic: unknown, visit: (op: string, args: unknown[]) => void): void => {
  if (Array.isArray(logic)) {
    logic.forEach((item) => walk(item, visit));
    return;
  }
  const operation = asOperation(logic);
  if (!operation) return;
  visit(...operation);
  operation[1].forEach((arg) => walk(arg, visit));
};

/** Every variable a rule references, in first-seen order. */
export const collectVars = (logic: unknown): string[] => {
  const vars = new Set<string>();
  walk(logic, (op, args) => {
    if (op === 'var') vars.add(String(args[0] ?? ''));
  });
  return [...vars];
};

/** Operators a rule uses that this interpreter does not support. */
export const unsupportedOperators = (logic: unknown): string[] => {
  const ops = new Set<string>();
  walk(logic, (op) => {
    if (!isOperator(op)) ops.add(op);
  });
  return [...ops];
};

function checkArity(op: string, args: unknown[]): void {
  const n = args.length;
  const valid = op === 'var' ? n === 1 && typeof args[0] === 'string' && args[0] !== '' :
    ['!','!!','cents'].includes(op) ? n === 1 :
    ['==','===','!=','!==','>','>=','/','in'].includes(op) ? n === 2 :
    ['<','<='].includes(op) ? n === 2 || n === 3 : op === '-' ? n === 1 || n === 2 :
    op === 'if' ? n >= 3 && n % 2 === 1 : n >= 1;
  if (!valid) throw new RuleSyntaxError(`Invalid operands for ${op}`);
}
/** Static structural and type check for rule authoring. */
export const validateExpression = (logic: unknown, types: Readonly<Record<string,string>>): string => {
  if (Array.isArray(logic)) { logic.forEach(x=>validateExpression(x,types)); return 'array'; }
  const op = asOperation(logic);
  if (!op) { if (typeof logic === 'number' && !Number.isFinite(logic)) throw new RuleSyntaxError('Non-finite literal'); return typeof logic; }
  const [name,args] = op;
  if (!isOperator(name)) throw new RuleSyntaxError(`Unsupported operator ${name}`);
  checkArity(name,args);
  if (name==='var') { const t=types[String(args[0])]; if (!t) throw new RuleSyntaxError(`Unknown variable ${args[0]}`); return t; }
  const ts=args.map(x=>validateExpression(x,types));
  if (['<','<=','>','>=','+','-','*','/','min','max','cents'].includes(name) && ts.some(t=>t!=='number')) throw new RuleSyntaxError(`Numeric operands required for ${name}`);
  if (name==='/' && args[1]===0) throw new RuleSyntaxError('Division by zero');
  if (['and','or','!','!!'].includes(name) && ts.some(t=>t!=='boolean')) throw new RuleSyntaxError(`Boolean operands required for ${name}`);
  if (name==='if') { if (ts.slice(0,-1).some((t,i)=>i%2===0 ? t!=='boolean' : t!==ts.at(-1))) throw new RuleSyntaxError('Inconsistent if expression'); return ts.at(-1)!; }
  if (['==','===','!=','!=='].includes(name) && ts[0]!==ts[1]) throw new RuleSyntaxError('Incompatible comparison types');
  return ['+','-','*','/','min','max','cents'].includes(name) ? 'number' : 'boolean';
};
