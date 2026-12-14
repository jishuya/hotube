import test from 'node:test';
import assert from 'node:assert/strict';
import { getNoticeSettings, saveTemplate } from '../src/services/pushApi.js';

const template = { id: '1', message: '테스트' };

test('구버전 응답, HTML 또는 잘못된 목록은 렌더링 전에 거부한다', async (t) => {
  globalThis.localStorage = { getItem: () => null };
  t.after(() => { delete globalThis.localStorage; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('<html></html>'));
  await assert.rejects(getNoticeSettings(), /알림 설정/);
  for (const data of [
    { notice: null }, { templates: {}, notices: [] }, { templates: [null], notices: [] },
    { templates: [], notices: [template] }, { templates: [], notices: null },
  ]) {
    fetch.mock.mockImplementation(async () => Response.json(data));
    await assert.rejects(getNoticeSettings(), /알림 설정/);
  }
  await assert.rejects(saveTemplate('test'), /저장한 문구/);
  const valid = { templates: [template], notices: [{ ...template, groups: ['dad'] }] };
  fetch.mock.mockImplementation(async () => Response.json(valid));
  assert.deepEqual(await getNoticeSettings(), valid);
});
