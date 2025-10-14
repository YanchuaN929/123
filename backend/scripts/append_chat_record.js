#!/usr/bin/env node
// 辅助脚本：安全地向 chat_record_2.json 追加条目
const fs = require('fs');
const path = require('path');

const chatRecordPath = path.resolve(__dirname, '../../docs/chat_record_2.json');

function appendEntry(entry) {
  try {
    const raw = fs.readFileSync(chatRecordPath, 'utf8');
    const arr = JSON.parse(raw);
    const maxSeq = arr.reduce((m, e) => Math.max(m, e.sequence || 0), 0);
    entry.sequence = entry.sequence || (maxSeq + 1);
    arr.push(entry);
    const tmpPath = chatRecordPath + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(arr, null, 2), 'utf8');
    fs.renameSync(tmpPath, chatRecordPath);
    console.log(`[append_chat_record] 成功写入 sequence=${entry.sequence}`);
    return entry.sequence;
  } catch (e) {
    console.error('[append_chat_record] 错误:', e.message);
    throw e;
  }
}

// 如果作为模块使用
if (require.main === module) {
  const entry = JSON.parse(process.argv[2] || '{}');
  appendEntry(entry);
} else {
  module.exports = { appendEntry };
}

