const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const {
  ensureAppNoticeSchema, getNoticeSettings, saveTemplate, deleteTemplate, publishNotice, withdrawNotice, getUnreadNotice, acknowledgeNotice,
} = require('../src/services/appNoticeService');

test('only admins with developer mode enabled can manage the notice', async (t) => {
  const query = t.mock.method(db, 'query', async (_sql, [id]) => ({
    rows: [{ role: id, developer_mode: id !== 'admin' }],
  }));
  for (const role of ['admin', 'sub-admin', 'user']) {
    await assert.rejects(getNoticeSettings(role), { status: 403 });
    await assert.rejects(publishNotice(role, 'test'), { status: 403 });
    await assert.rejects(saveTemplate(role, 'test'), { status: 403 });
    await assert.rejects(deleteTemplate(role, 'id'), { status: 403 });
    await assert.rejects(withdrawNotice(role, 'id'), { status: 403 });
  }
  assert.equal(query.mock.callCount(), 15);
});

test('notice text is required, bounded and stored as plain text', async (t) => {
  const query = t.mock.method(db, 'query', async (sql, args) => ({
    rows: sql.includes('INSERT') ? [{ id: args[0], message: args[2] }] : [{ role: 'admin', developer_mode: true }],
  }));
  for (const message of [null, 5, '  \n', 'x'.repeat(501), 'x\0']) {
    await assert.rejects(publishNotice('owner', message), { status: 400 });
  }
  for (const groups of [undefined, [], ['etc']]) {
    await assert.rejects(publishNotice('owner', 'hello', groups), { status: 400 });
  }
  const notice = await saveTemplate('owner', '  좋아요!\n<3  ');
  assert.equal(notice.message, '좋아요!\n<3');
  assert.deepEqual(query.mock.calls.at(-1).arguments[1], [notice.id, 'owner', notice.message]);
});

test('notices persist per account and stale actions cannot affect a replacement', {
  skip: !process.env.NOTICE_TEST_DATABASE_URL,
}, async (t) => {
  const { Client } = require('pg');
  const client = new Client({ connectionString: process.env.NOTICE_TEST_DATABASE_URL });
  await client.connect();
  t.after(async () => {
    await client.query('ROLLBACK');
    await client.end();
  });
  await client.query('BEGIN');
  await client.query('CREATE SCHEMA notice_test');
  await client.query('SET LOCAL search_path TO notice_test');
  await client.query('CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT, developer_mode BOOLEAN, category TEXT)');
  await client.query(`INSERT INTO users VALUES ('owner','admin',true,'dad'), ('a','user',false,'dad'),
    ('b','user',false,'mom'), ('spouse','sub-admin',false,'mom'), ('other','admin',true,'dad')`);
  t.mock.method(db, 'query', client.query.bind(client));
  await ensureAppNoticeSchema();
  assert.equal(await getUnreadNotice('a'), null);
  assert.equal(await publishNotice('owner', '첫 안내', ['dad']), 1);
  const first = await getUnreadNotice('a');
  assert.equal(first.message, '첫 안내');
  assert.equal(await getUnreadNotice('b'), null);
  await acknowledgeNotice('a', first.id);
  assert.equal(await publishNotice('owner', first.message, ['dad']), 0);
  assert.equal(await getUnreadNotice('a'), null);
  await publishNotice('owner', '두 번째', ['mom', 'dad']);
  const next = await getUnreadNotice('a');
  assert.deepEqual(await getUnreadNotice('b'), next);
  assert.equal(await getUnreadNotice('spouse'), null);
  await publishNotice('owner', '가족 안내', ['couple', 'mom']);
  assert.equal(await getUnreadNotice('owner'), null);
  assert.equal((await getUnreadNotice('spouse')).message, '가족 안내');
  assert.equal((await getUnreadNotice('b')).message, '가족 안내');
  await acknowledgeNotice('a', first.id);
  await assert.rejects(withdrawNotice('owner', first.id), { status: 409 });
  assert.deepEqual(await getUnreadNotice('a'), next);
  const settings = await getNoticeSettings('owner');
  assert.deepEqual(settings.notices.find((item) => item.id === next.id).groups, ['dad']);
  await withdrawNotice('owner', next.id);
  assert.equal(await getUnreadNotice('a'), null);
  assert.equal((await getUnreadNotice('b')).message, '가족 안내');
  await publishNotice('owner', '가족 안내', ['mom'], true);
  assert.equal((await getUnreadNotice('b')).isErrorNotice, true);
  assert.equal((await getUnreadNotice('spouse')).isErrorNotice, false);
  const saved = await saveTemplate('owner', '저장 문구');
  assert.deepEqual(await saveTemplate('owner', saved.message), saved);
  assert.deepEqual((await getNoticeSettings('other')).templates, []);
  await deleteTemplate('other', saved.id);
  assert.deepEqual((await getNoticeSettings('owner')).templates, [saved]);
  await deleteTemplate('owner', saved.id);
  assert.deepEqual((await getNoticeSettings('owner')).templates, []);
});
