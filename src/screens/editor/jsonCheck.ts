// src/screens/editor/jsonCheck.ts
// فاحص JSON حقيقي (بيشتغل جوا الـ WebView كنص). لازم يفضل نص (String.raw) لأن
// Hermes مبيرجعش كود الدوال من toString.
// checkJson(text, allowComments) => [{ severity:'error'|'warning', line, col, message }]
export const JSON_CHECK_SRC = String.raw`
function checkJson(text, allowComments) {
  var out = [];
  var i = 0, n = text.length;
  if (text.trim() === '') return out;
  function lc(pos) {
    var line = 1, last = -1;
    for (var k = 0; k < pos && k < n; k++) if (text.charCodeAt(k) === 10) { line++; last = k; }
    return { line: line, col: pos - last };
  }
  function fail(pos, msg) {
    var p = lc(Math.min(pos, n));
    var e = new Error(msg); e.pos = p; throw e;
  }
  function warn(pos, msg) {
    var p = lc(pos);
    out.push({ severity: 'warning', line: p.line, col: p.col, message: msg });
  }
  function ws() {
    for (;;) {
      var c = text[i];
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '﻿') { i++; continue; }
      if (allowComments && c === '/' && text[i + 1] === '/') {
        while (i < n && text[i] !== '\n') i++;
        continue;
      }
      if (allowComments && c === '/' && text[i + 1] === '*') {
        var end = text.indexOf('*/', i + 2);
        if (end < 0) fail(i, 'Unterminated comment');
        i = end + 2;
        continue;
      }
      break;
    }
  }
  function str() {
    var start = i;
    i++;
    var s = '';
    for (;;) {
      if (i >= n) fail(start, 'Unterminated string');
      var c = text[i];
      if (c === '"') { i++; return s; }
      if (c === '\n') fail(i, 'Unterminated string (line break inside a string)');
      if (c === '\\') {
        var d = text[i + 1];
        if ('"\\/bfnrt'.indexOf(d) >= 0 && d !== undefined) { s += d; i += 2; continue; }
        if (d === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.substr(i + 2, 4))) fail(i, 'Invalid unicode escape');
          s += text.substr(i, 6); i += 6; continue;
        }
        fail(i, 'Invalid escape sequence');
      }
      s += c; i++;
    }
  }
  function val(depth) {
    if (depth > 200) fail(i, 'Nesting too deep');
    ws();
    var c = text[i];
    if (c === undefined) fail(i, 'Unexpected end of file');
    if (c === '{') {
      i++;
      var seen = {};
      ws();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (text[i] === '}' ) fail(i, 'Trailing comma is not allowed in JSON');
        if (text[i] !== '"') fail(i, text[i] === undefined ? 'Unexpected end of file' : 'Property name must be in double quotes');
        var ks = i;
        var key = str();
        if (Object.prototype.hasOwnProperty.call(seen, '$' + key)) warn(ks, 'Duplicate key "' + key + '" - the last value wins');
        seen['$' + key] = true;
        ws();
        if (text[i] !== ':') fail(i, "Expected ':' after property name");
        i++;
        val(depth + 1);
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail(i, text[i] === undefined ? 'Unexpected end of file' : "Expected ',' or '}'");
      }
    }
    if (c === '[') {
      i++;
      ws();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        ws();
        if (text[i] === ']') fail(i, 'Trailing comma is not allowed in JSON');
        val(depth + 1);
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail(i, text[i] === undefined ? 'Unexpected end of file' : "Expected ',' or ']'");
      }
    }
    if (c === '"') { str(); return; }
    var m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(i, i + 64));
    if (m && m[0].length) { i += m[0].length; return; }
    if (text.substr(i, 4) === 'true' || text.substr(i, 4) === 'null') { i += 4; return; }
    if (text.substr(i, 5) === 'false') { i += 5; return; }
    if (c === "'") fail(i, 'Strings must use double quotes');
    fail(i, 'Unexpected character ' + JSON.stringify(c));
  }
  try {
    val(0);
    ws();
    if (i < n) fail(i, 'Unexpected content after the end of the JSON value');
  } catch (e) {
    if (e && e.pos) out.push({ severity: 'error', line: e.pos.line, col: e.pos.col, message: e.message });
    else throw e;
  }
  return out;
}
`;
