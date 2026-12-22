import { beforeAll, describe, expect, test } from 'vitest';
import { SETUP, startBackend, type Backend } from '../backend';

let b: Backend;
let ana: string, ben: string, outsider: string;
const S = [1, 2, 3, 3];
const run = (stars: [boolean, boolean, boolean], at: number, more = {}) => ({ stars: { goal: stars[0], blocks: stars[1], bonus: stars[2] }, attempts: 1, failStreak: 0, at, work: { code: 'x' }, ...more });

beforeAll(async () => {
  b = await startBackend();
  ana = await b.teacher('ana@school.test');
  ben = await b.teacher('Ben@School.test');
  outsider = await b.teacher('someone@else.test', false);
}, 30_000);

let ips = 0;
async function makeClass(teacher: string, band = '8-10') {
  const id = await b.rpc('quest_create_class', { p_name: 'Tuesday', p_band: band }, { user: teacher });
  const c = await b.rpc('quest_class', { p_class: id }, { user: teacher });
  return { id: id as string, code: c.code as string, ip: `10.1.0.${++ips}` };
}
const join = (code: string, p_nickname: string | null = 'Brave Falcon 12', p_secret: number[] | null = S, ip = '10.0.0.2') => b.rpc('quest_join', { p_code: code, p_nickname, p_secret }, { ip });
const back = (code: string, p_nickname: string, p_secret: number[], ip = '10.0.0.3', p_new = false) => b.rpc('quest_return', { p_code: code, p_nickname, p_secret, p_new }, { ip });
const view = (id: string, user: string) => b.rpc('quest_class', { p_class: id }, { user });

test('the setup file can be run again without losing anything', async () => {
  const c = await makeClass(ana);
  await b.db.exec(SETUP);
  expect((await view(c.id, ana)).code).toBe(c.code);
});

describe('students', () => {
  test('join, play, leave and return on another device', async () => {
    const c = await makeClass(ana);
    expect(c.code).toMatch(/^[CDFGHJKMNPQRTVWXY34679]{6}$/);
    expect(await join(c.code, null, null)).toEqual({ status: 'ok', band: '8-10' });
    const { token } = await join(c.code.toLowerCase());
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const now = Date.now();
    expect(await b.rpc('quest_sync', { p_token: token, p_changes: { 'w3-m1': run([true, false, false], now - 5000, { attempts: 4 }), 'free-3': run([false, false, false], now) } })).toEqual({ status: 'ok', band: '8-10', unlocked: [] });
    await b.rpc('quest_leave', { p_token: token });
    expect((await b.rpc('quest_sync', { p_token: token })).status).toBe('signed_out');

    const again = await back(c.code, 'Brave Falcon 12', S);
    const all = await b.rpc('quest_sync', { p_token: again.token, p_all: true });
    expect(all.missions['w3-m1']).toMatchObject({ stars: { goal: true, blocks: false, bonus: false }, attempts: 4, work: { code: 'x' }, at: now - 5000 });
    expect(Object.keys(all.missions).sort()).toEqual(['free-3', 'w3-m1']);
  });

  test('two devices: stars add up and the newest code wins, whatever order they arrive in', async () => {
    const c = await makeClass(ana);
    const { token } = await join(c.code);
    const now = Date.now();
    const send = (m: object) => b.rpc('quest_sync', { p_token: token, p_changes: { 'w1-m1': m }, p_all: true });
    await send(run([true, false, false], now - 1000, { work: { code: 'new' }, failStreak: 0, attempts: 3 }));
    const { missions } = await send(run([false, true, false], now - 9000, { work: { code: 'old' }, failStreak: 7, attempts: 2 }));
    expect(missions['w1-m1']).toMatchObject({ stars: { goal: true, blocks: true, bonus: false }, work: { code: 'new' }, failStreak: 0, attempts: 3 });
    // A device clock that is far ahead cannot block later saves.
    const far = await send(run([false, false, false], now + 1e12));
    expect(far.missions['w1-m1'].at).toBeLessThanOrEqual(Date.now() + 1000);
  });

  test('only generated nicknames, real missions and reasonable sizes are accepted', async () => {
    const c = await makeClass(ana);
    for (const name of ['Emma Smith', 'Brave Falcon 5', 'Brave Falcon 12x', '<b>', 'brave falcon 12', '']) expect(await join(c.code, name), name).toEqual({ status: 'bad' });
    for (const secret of [[1, 2, 3], [1, 2, 3, 12], [1, 2, 3, -1], [], [1, 2, 3, null as never], null]) expect(await join(c.code, 'Calm Fox 10', secret)).toEqual({ status: 'bad' });
    const { token } = await join(c.code);
    expect(await join(c.code)).toEqual({ status: 'taken' });
    const { missions } = await b.rpc('quest_sync', { p_token: token, p_all: true, p_changes: { 'w9-m1': run([true, true, true], 1), 'w1-m2': run([true, true, true], 1, { work: { code: 'x'.repeat(100001) } }), 'w1-m3': run([true, true, true], 1) } });
    expect(Object.keys(missions)).toEqual(['w1-m3']);
    expect(await b.rpc('quest_sync', { p_token: token, p_changes: [1] })).toEqual({ status: 'bad' });
  });

  test('a picture secret is locked after 5 wrong tries, and only for that student', async () => {
    const c = await makeClass(ana);
    await join(c.code);
    await join(c.code, 'Calm Fox 10');
    for (let i = 0; i < 5; i++) expect(await back(c.code, 'Brave Falcon 12', [0, 0, 0, i], c.ip)).toEqual({ status: 'no_match' });
    const locked = await back(c.code, 'Brave Falcon 12', S, c.ip);
    expect(locked.status).toBe('locked');
    expect(locked.seconds).toBeGreaterThan(290);
    expect((await back(c.code, 'Calm Fox 10', S, c.ip)).status).toBe('ok');
    await b.db.query(`update quest.students set locked_until = now() - interval '1 second' where nickname = 'Brave Falcon 12' and class_id = $1`, [c.id]);
    expect((await back(c.code, 'Brave Falcon 12', S, c.ip)).status).toBe('ok');
  });

  test('guessing class codes is slowed down for that network only', async () => {
    const c = await makeClass(ana);
    for (let i = 0; i < 40; i++) expect((await join('CCCCCC', null, null, '6.6.6.6')).status).toBe('no_class');
    expect((await join(c.code, null, null, '6.6.6.6')).status).toBe('slow_down');
    expect((await back(c.code, 'Brave Falcon 12', S, '6.6.6.6')).status).toBe('slow_down');
    expect((await join(c.code, null, null, '7.7.7.7')).status).toBe('ok');
    const { rows } = await b.db.query<{ who: string }>('select distinct who from quest.wrong_guesses');
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.who))).toBe(true);
  });

  test('the secret is stored only as a hash, and the token too', async () => {
    const c = await makeClass(ana);
    const { token } = await join(c.code);
    const { rows } = await b.db.query<{ t: string }>(`select string_agg(s::text, ' ') || (select string_agg(x::text, ' ') from quest.student_sessions x) as t from quest.students s`);
    expect(rows[0]!.t).not.toContain(token);
    expect(rows[0]!.t).not.toContain('1,2,3,3');
    expect(rows[0]!.t).toContain('$2a$08$');
  });
});

describe('teachers', () => {
  test('see their class, unlock worlds, reset a secret, remove, close and delete', async () => {
    const c = await makeClass(ana);
    const { token } = await join(c.code);
    await b.rpc('quest_sync', { p_token: token, p_changes: { 'w3-m1': run([false, false, false], Date.now(), { failStreak: 5, attempts: 5 }) } });
    const seen = await view(c.id, ana);
    const [student] = seen.students;
    expect(student).toMatchObject({ nickname: 'Brave Falcon 12', missions: { 'w3-m1': { failStreak: 5, attempts: 5 } } });
    expect(JSON.stringify(seen)).not.toMatch(/secret|hash|\$2a/);
    expect(await b.rpc('quest_student_work', { p_student: student.id, p_mission: 'w3-m1' }, { user: ana })).toEqual({ code: 'x' });

    expect(await b.rpc('quest_unlock', { p_student: student.id, p_worlds: [6, 8] }, { user: ana })).toBe(true);
    expect((await b.rpc('quest_sync', { p_token: token })).unlocked).toEqual([6, 8]);
    await expect(b.rpc('quest_unlock', { p_student: student.id, p_worlds: [9] }, { user: ana })).rejects.toThrow();

    expect(await b.rpc('quest_reset_secret', { p_student: student.id }, { user: ana })).toBe(true);
    expect((await b.rpc('quest_sync', { p_token: token })).status).toBe('signed_out');
    expect((await back(c.code, student.nickname, [5, 5, 5, 5])).status).toBe('new_secret');
    const fresh = await back(c.code, student.nickname, [5, 5, 5, 5], '10.0.0.3', true);
    expect(fresh.status).toBe('ok');
    expect((await back(c.code, student.nickname, S, c.ip)).status).toBe('no_match');

    expect(await b.rpc('quest_set_closed', { p_class: c.id, p_closed: true }, { user: ana })).toBe(true);
    expect((await b.rpc('quest_sync', { p_token: fresh.token })).status).toBe('closed');
    expect((await join(c.code, 'Calm Fox 11')).status).toBe('closed');
    await b.rpc('quest_set_closed', { p_class: c.id, p_closed: false }, { user: ana });

    await join(c.code, 'Calm Fox 11');
    expect(await b.rpc('quest_remove_student', { p_student: student.id }, { user: ana })).toBe(true);
    expect((await view(c.id, ana)).students.map((s: { nickname: string }) => s.nickname)).toEqual(['Calm Fox 11']);

    expect(await b.rpc('quest_delete_class', { p_class: c.id }, { user: ana })).toBe(true);
    const left = await b.db.query(`select 1 from quest.students where class_id = $1 union all select 1 from quest.progress where student_id = $2`, [c.id, student.id]);
    expect(left.rows).toEqual([]);
  });

  test("cannot read or change anything in another teacher's class", async () => {
    const c = await makeClass(ana);
    const { token } = await join(c.code);
    await b.rpc('quest_sync', { p_token: token, p_changes: { 'w3-m1': run([true, false, false], Date.now()) } });
    const student = (await view(c.id, ana)).students[0].id;
    for (const user of [ben, outsider]) {
      expect(await view(c.id, user)).toBeNull();
      expect(await b.rpc('quest_student_work', { p_student: student, p_mission: 'w3-m1' }, { user })).toBeNull();
      expect(await b.rpc('quest_unlock', { p_student: student, p_worlds: [1] }, { user })).toBe(false);
      expect(await b.rpc('quest_reset_secret', { p_student: student }, { user })).toBe(false);
      expect(await b.rpc('quest_remove_student', { p_student: student }, { user })).toBe(false);
      expect(await b.rpc('quest_set_closed', { p_class: c.id, p_closed: true }, { user })).toBe(false);
      expect(await b.rpc('quest_delete_class', { p_class: c.id }, { user })).toBe(false);
      for (const table of ['classes', 'students', 'progress']) {
        const columns = table === 'students' ? 'id, class_id' : '*';
        const rows = await b.as({ user }, (q) => q(`select ${columns} from quest.${table}`));
        expect(rows.filter((r) => [r.id, r.class_id, r.student_id].some((x) => x === c.id || x === student)), table).toEqual([]);
      }
    }
    expect((await b.rpc('quest_teacher_home', {}, { user: ben })).classes.some((x: { id: string }) => x.id === c.id)).toBe(false);
    expect((await view(c.id, ana)).students).toHaveLength(1);
    await expect(b.as({ user: ben }, (q) => q(`insert into quest.classes (name, age_band, teacher_id) values ('x', '5-7', $1)`, [ana]))).rejects.toThrow(/permission denied/);
  });

  test('only approved, confirmed email addresses are teachers', async () => {
    const waiting = await b.teacher('later@school.test', true, false);
    for (const user of [outsider, waiting]) {
      expect(await b.rpc('quest_teacher_home', {}, { user })).toEqual({ approved: false });
      await expect(b.rpc('quest_create_class', { p_name: 'x', p_band: '5-7' }, { user })).rejects.toThrow(/row-level security/);
    }
    expect((await b.rpc('quest_teacher_home', {}, { user: ben })).approved).toBe(true); // capital letters do not matter
  });
});

test('people who are not signed in can call only the student functions and read no table', async () => {
  for (const [name, args] of [['quest_teacher_home', {}], ['quest_class', { p_class: ana }], ['quest_create_class', { p_name: 'x', p_band: '5-7' }], ['quest_reset_secret', { p_student: ana }], ['quest_delete_class', { p_class: ana }]] as const)
    await expect(b.rpc(name, args), name).rejects.toThrow(/permission denied/);
  for (const table of ['approved_teachers', 'classes', 'students', 'student_sessions', 'progress', 'wrong_guesses', 'scramble'])
    await expect(b.as({}, (q) => q(`select * from quest.${table}`)), table).rejects.toThrow(/permission denied/);
  for (const table of ['approved_teachers', 'student_sessions', 'wrong_guesses', 'scramble'])
    await expect(b.as({ user: ana }, (q) => q(`select * from quest.${table}`)), table).rejects.toThrow(/permission denied/);
  await expect(b.as({ user: ana }, (q) => q('select secret_hash from quest.students'))).rejects.toThrow(/permission denied/);
  await expect(b.as({ user: ana }, (q) => q('select quest.sign_in($1)', [ana]))).rejects.toThrow(/permission denied/);
  const { rows } = await b.db.query(`select relname from pg_class where relnamespace = 'quest'::regnamespace and relkind = 'r' and not relrowsecurity`);
  expect(rows).toEqual([]);
});

test('one student cannot reach another: a token opens only its own data', async () => {
  const c = await makeClass(ana);
  const one = await join(c.code);
  const two = await join(c.code, 'Calm Fox 10');
  await b.rpc('quest_sync', { p_token: one.token, p_changes: { 'w1-m1': run([true, true, true], Date.now()) } });
  expect((await b.rpc('quest_sync', { p_token: two.token, p_all: true })).missions).toEqual({});
  for (const token of ['', 'x', null, two.token.toUpperCase()]) expect((await b.rpc('quest_sync', { p_token: token, p_all: true })).status).toBe('signed_out');
});

test('classes are deleted 12 months after the last activity', async () => {
  const [old, recent] = [await makeClass(ana), await makeClass(ana)];
  await join(old.code);
  await b.db.query(`update quest.classes set last_activity = now() - interval '12 months 1 day' where id = $1`, [old.id]);
  await b.db.query(`update quest.classes set last_activity = now() - interval '11 months' where id = $1`, [recent.id]);
  await b.db.query('select quest.clean_up()');
  expect(await view(old.id, ana)).toBeNull();
  expect((await view(recent.id, ana)).id).toBe(recent.id);
});
