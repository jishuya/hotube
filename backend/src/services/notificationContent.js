const { HttpError } = require('../httpErrors');

const MEDIA_MESSAGE = '👶🏻호튜브에 새로운 사진 또는 영상이 올라왔어요';

function validateMessage(message) {
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text || text.length > 500 || text.includes('\0')) {
    throw new HttpError(400, '알림 내용을 1~500자로 입력해 주세요.');
  }
  return text;
}

function validateGroups(groups) {
  if (!Array.isArray(groups) || !groups.length || groups.length > 4
    || groups.some((group) => !['all', 'dad', 'mom', 'couple'].includes(group))) {
    throw new HttpError(400, '알림을 보낼 가족을 선택해 주세요.');
  }
  return [...new Set(groups)].sort();
}

module.exports = { MEDIA_MESSAGE, validateMessage, validateGroups };
