const { randomUUID } = require('node:crypto');
const db = require('../db');
const { HttpError } = require('../httpErrors');
const { isDeveloperMode } = require('./developerModeService');
const { validateMessage, validateGroups } = require('./notificationContent');

async function ensureAppNoticeSchema() {
  await db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_read_notice_id UUID');
  await db.query(`
    CREATE TABLE IF NOT EXISTS family_notices (
      family TEXT PRIMARY KEY,
      id UUID NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
      message TEXT NOT NULL
    )
  `);
  await db.query('ALTER TABLE family_notices ADD COLUMN IF NOT EXISTS is_error BOOLEAN NOT NULL DEFAULT FALSE');
  await db.query(`
    CREATE TABLE IF NOT EXISTS notification_templates (
      id UUID PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (author_id, message)
    )
  `);
}

async function requireDeveloper(userId) {
  if (!await isDeveloperMode(userId)) {
    throw new HttpError(403, '개발자 모드를 켠 관리자만 안내를 관리할 수 있습니다.');
  }
}

async function getNoticeSettings(userId) {
  await requireDeveloper(userId);
  const notices = await db.query(`
    SELECT id, message, is_error AS "isErrorNotice", array_agg(family ORDER BY family) AS groups
    FROM family_notices GROUP BY id, message, is_error ORDER BY id
  `);
  const templates = await db.query(`
    SELECT id, message FROM notification_templates WHERE author_id = $1 ORDER BY created_at DESC
  `, [userId]);
  return { notices: notices.rows, templates: templates.rows };
}

async function saveTemplate(userId, message) {
  await requireDeveloper(userId);
  const { rows } = await db.query(`
    INSERT INTO notification_templates (id, author_id, message) VALUES ($1, $2, $3)
    ON CONFLICT (author_id, message) DO UPDATE SET created_at = CURRENT_TIMESTAMP
    RETURNING id, message
  `, [randomUUID(), userId, validateMessage(message)]);
  return rows[0];
}

async function deleteTemplate(userId, id) {
  await requireDeveloper(userId);
  await db.query('DELETE FROM notification_templates WHERE author_id = $1 AND id::text = $2', [userId, id]);
}

async function publishNotice(userId, message, groups, isErrorNotice = false) {
  await requireDeveloper(userId);
  const text = validateMessage(message);
  const families = validateGroups(groups);
  // Each family keeps its own latest popup. Retrying the same text preserves acknowledgements.
  const { rows } = await db.query(`
    INSERT INTO family_notices (id, author_id, message, family, is_error)
    SELECT $1, $2, $3, unnest($4::text[]), $5
    ON CONFLICT (family) DO UPDATE
    SET id = EXCLUDED.id, author_id = EXCLUDED.author_id, message = EXCLUDED.message, is_error = EXCLUDED.is_error
    WHERE (family_notices.author_id, family_notices.message, family_notices.is_error)
      IS DISTINCT FROM (EXCLUDED.author_id, EXCLUDED.message, EXCLUDED.is_error)
    RETURNING family
  `, [randomUUID(), userId, text, families, isErrorNotice]);
  return rows.length;
}

async function withdrawNotice(userId, id) {
  await requireDeveloper(userId);
  const result = await db.query('DELETE FROM family_notices WHERE id::text = $1', [id]);
  if (!result.rowCount) throw new HttpError(409, '게시된 안내가 변경되었습니다. 새로고침해 주세요.');
}

const matchingFamily = `(n.family = 'all' OR n.family = CASE WHEN u.role IN ('admin', 'sub-admin') THEN 'couple' ELSE u.category END)
  AND n.author_id <> u.id`;

async function getUnreadNotice(userId) {
  const { rows } = await db.query(`
    SELECT n.id, n.message, n.is_error AS "isErrorNotice" FROM family_notices n
    JOIN users u ON u.id = $1
    WHERE ${matchingFamily} AND u.last_read_notice_id IS DISTINCT FROM n.id
  `, [userId]);
  return rows[0] || null;
}

async function acknowledgeNotice(userId, id) {
  await db.query(`
    UPDATE users u SET last_read_notice_id = n.id FROM family_notices n
    WHERE u.id = $1 AND n.id::text = $2 AND ${matchingFamily}
  `, [userId, id]);
}

module.exports = { ensureAppNoticeSchema, getNoticeSettings, saveTemplate, deleteTemplate, publishNotice,
  withdrawNotice, getUnreadNotice, acknowledgeNotice };
