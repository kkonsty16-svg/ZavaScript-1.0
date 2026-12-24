/* ZavaScript 1.0 */
(function (root) {
  'use strict';

  function showBanner(text, color) {
    if (typeof document === 'undefined' || !document.body) { console.log('[Zava] ' + text); return; }
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:' + (color || '#003') + ';color:#fff;padding:8px 12px;font:12px/1.4 monospace;white-space:pre-wrap;max-height:40vh;overflow:auto;';
    d.textContent = '[Zava] ' + text;
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 8000);
  }

  function lex(src) {
    const tokens = []; let i = 0, line = 1;
    const isDigit = c => c >= '0' && c <= '9';
    const isIdStart = c => /[A-Za-z_]/.test(c);
    const isId = c => /[A-Za-z0-9_]/.test(c);
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c) || c === '\u00A0' || c === '\u200B' || c === '\uFEFF' || c === '\u2028' || c === '\u2029') { if (c === '\n') line++; i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '"' || c === "'") {
        const q = c; let j = i + 1, s = '';
        while (j < src.length && src[j] !== q) { if (src[j] === '\\' && j + 1 < src.length) { s += src[j + 1]; j += 2; } else { s += src[j]; j++; } }
        if (j >= src.length) throw new Error('Unterminated string (line ' + line + ')');
        tokens.push({ type: 'STRING', value: s, quote: q, line }); i = j + 1; continue;
      }
      if (isDigit(c)) { let j = i, s = ''; while (j < src.length && (isDigit(src[j]) || src[j] === '.')) { s += src[j]; j++; } tokens.push({ type: 'NUMBER', value: parseFloat(s), line }); i = j; continue; }
      if (isIdStart(c)) { let j = i, s = ''; while (j < src.length && isId(src[j])) { s += src[j]; j++; } tokens.push({ type: 'ID', value: s, line }); i = j; continue; }
      const two = src.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '~=', '&&', '||'].includes(two)) { tokens.push({ type: 'OP', value: two, line }); i += 2; continue; }
      if ('+-*/%<>!=(){}[];:,'.includes(c)) { tokens.push({ type: 'OP', value: c, line }); i++; continue; }
      throw new Error("Unknown character '" + c + "' (line " + line + ')');
    }
    tokens.push({ type: 'EOF', value: null, line });
    return tokens;
  }

  function parse(tokens) {
    let p = 0;
    const peek = (o = 0) => tokens[p + o];
    const next = () => tokens[p++];
    const isOp = (v, o = 0) => peek(o).type === 'OP' && peek(o).value === v;
    const isKw = (v, o = 0) => peek(o).type === 'ID' && peek(o).value === v;
    const expect = (type, value) => { const t = peek(); if (t.type !== type || (value !== undefined && t.value !== value)) throw new Error('Expected ' + (value || type) + ", got '" + t.value + "' (line " + t.line + ')'); return next(); };
    const expectKw = v => { if (!isKw(v)) throw new Error("Expected '" + v + "' (line " + peek().line + ')'); return next(); };
    const expectIdString = () => { const t = expect('STRING'); if (t.quote !== "'") throw new Error("id/key must use single quotes '...' (line " + t.line + ')'); return t.value; };
    const expectDoubleString = (what) => { const t = expect('STRING'); if (t.quote !== '"') throw new Error(what + ' must use double quotes "..." (line ' + t.line + ')'); return t.value; };

    function eatSep() {
      if (isOp(':') || isOp(';')) { next(); return true; }
      return false;
    }
    function expectSep(what) {
      if (!eatSep()) throw new Error('Expected ":" separator' + (what ? ' after ' + what : '') + ' (line ' + peek().line + ')');
    }

    function parseExpr() { return parseOr(); }
    function parseOr() { let l = parseAnd(); while (isOp('||')) { next(); l = { type: 'Bin', op: '||', left: l, right: parseAnd() }; } return l; }
    function parseAnd() { let l = parseEq(); while (isOp('&&')) { next(); l = { type: 'Bin', op: '&&', left: l, right: parseEq() }; } return l; }
    function parseEq() { let l = parseCmp(); while (isOp('==') || isOp('!=') || isOp('~=')) { const op = next().value; l = { type: 'Bin', op, left: l, right: parseCmp() }; } return l; }
    function parseCmp() { let l = parseAdd(); while (isOp('<') || isOp('>') || isOp('<=') || isOp('>=')) { const op = next().value; l = { type: 'Bin', op, left: l, right: parseAdd() }; } return l; }
    function parseAdd() { let l = parseMul(); while (isOp('+') || isOp('-')) { const op = next().value; l = { type: 'Bin', op, left: l, right: parseMul() }; } return l; }
    function parseMul() { let l = parseUnary(); while (isOp('*') || isOp('/') || isOp('%')) { const op = next().value; l = { type: 'Bin', op, left: l, right: parseUnary() }; } return l; }
    function parseUnary() { if (isOp('!') || isOp('-')) { const op = next().value; return { type: 'Unary', op, arg: parseUnary() }; } return parsePostfix(); }

    function parsePostfix() {
      let e = parsePrimary();
      while (isOp('[')) {
        next();
        const idx = parseExpr();
        expect('OP', ']');
        e = { type: 'Index', target: e, index: idx };
      }
      return e;
    }

    function parseArrayLiteral() {
      expect('OP', '[');
      const items = [];
      while (!isOp(']') && peek().type !== 'EOF') {
        items.push(parseExpr());
        if (isOp(',')) next();
        else break;
      }
      expect('OP', ']');
      return { type: 'Array', items };
    }

    function parsePrimary() {
      const t = peek();
      if (t.type === 'NUMBER') { next(); return { type: 'Num', value: t.value }; }
      if (t.type === 'STRING') { next(); if (t.quote === "'") throw new Error("Regular strings must use double quotes \"...\" (line " + t.line + ')'); return { type: 'Str', value: t.value }; }
      if (t.type === 'ID' && t.value === 'Input' && isOp('(', 1)) { next(); next(); const id = expectIdString(); expect('OP', ')'); return { type: 'Input', id }; }
      if (t.type === 'ID' && t.value === 'Number' && isOp('(', 1)) { next(); next(); const e = parseExpr(); expect('OP', ')'); return { type: 'Number', arg: e }; }
      if (t.type === 'ID' && t.value === 'Short' && isOp('(', 1)) { next(); next(); const e = parseExpr(); expect('OP', ')'); return { type: 'Short', arg: e }; }
      if (t.type === 'ID' && t.value === 'Length' && isOp('(', 1)) { next(); next(); const e = parseExpr(); expect('OP', ')'); return { type: 'Length', arg: e }; }
      if (t.type === 'ID' && t.value === 'Join' && isOp('(', 1)) { next(); next(); const arr = parseExpr(); expect('OP', ','); const sep = parseExpr(); expect('OP', ')'); return { type: 'Join', arr, sep }; }
      if (t.type === 'ID') { if (t.value === 'true') { next(); return { type: 'Bool', value: true }; } if (t.value === 'false') { next(); return { type: 'Bool', value: false }; } next(); return { type: 'Var', name: t.value }; }
      if (isOp('(')) { next(); const e = parseExpr(); expect('OP', ')'); return e; }
      if (isOp('[')) return parseArrayLiteral();
      throw new Error("Unexpected token '" + t.value + "' (line " + t.line + ')');
    }

    function isCompareActionAhead() {
      if (!isKw('Compare')) return false;
      const save = p;
      try {
        next();
        parseExpr();
        return isOp('{');
      } catch (e) { return false; }
      finally { p = save; }
    }

    function parseEvent() {
      const t = peek();
      if (isKw('At')) {
        next();
        if (isKw('click')) { next(); expectKw('on'); const id = expectIdString(); return { kind: 'click', id }; }
        if (isKw('input')) { next(); expectKw('on'); const id = expectIdString(); return { kind: 'input', id }; }
        if (isKw('load')) { next(); return { kind: 'load' }; }
        if (isKw('frame')) { next(); return { kind: 'frame' }; }
        if (isKw('every')) { next(); const n = expect('NUMBER').value; if (n <= 0) throw new Error('every N: N > 0'); const unit = next().value; if (unit !== 'sec') throw new Error("Expected 'sec'"); return { kind: 'every', seconds: n }; }
        throw new Error("Unknown event after 'At': '" + peek().value + "'");
      }
      if (isKw('Compare')) { next(); const cond = parseExpr(); return { kind: 'compare', cond }; }
      throw new Error("Unknown event '" + t.value + "'");
    }

    function parseActionBlock() {
      expect('OP', '{');
      const actions = [];
      while (!isOp('}') && peek().type !== 'EOF') {
        actions.push(parseAction());
        eatSep();
      }
      expect('OP', '}');
      return actions;
    }

    function parseAction() {
      const t = peek();

      if (isKw('Compare') && isCompareActionAhead()) {
        next(); const cond = parseExpr();
        const actions = parseActionBlock();
        let elseActions = null;
        if (isKw('Else')) { next(); elseActions = parseActionBlock(); }
        return { type: 'if', cond, actions, elseActions };
      }

      // ---- Actions (with capital letters in ZavaScript) ----
      if (isKw('Change')) {
        next();
        if (isKw('text')) { next(); const expr = parseExpr(); expectKw('on'); const id = expectIdString(); return { type: 'changeText', id, expr }; }
        throw new Error("After 'Change' expected 'text' (line " + peek().line + ')');
      }
      if (isKw('Screen')) { next(); const id = expectIdString(); return { type: 'screen', id }; }
      if (isKw('Style')) { next(); const id = expectIdString(); const prop = expect('ID').value; const expr = parseExpr(); return { type: 'style', id, prop, expr }; }
      if (isKw('Sound')) { next(); const src = expectDoubleString('Sound path'); return { type: 'sound', src }; }
      if (isKw('Go')) { next(); expectKw('to'); const url = expectDoubleString('Go to URL'); return { type: 'goTo', url }; }
      if (isKw('Random')) { next(); const name = expect('ID').value; const min = parseExpr(); const max = parseExpr(); return { type: 'random', name, min, max }; }
      if (isKw('Alert')) { next(); const expr = parseExpr(); return { type: 'alert', expr }; }
      if (isKw('Log')) { next(); const expr = parseExpr(); return { type: 'log', expr }; }
      if (isKw('Save')) { next(); expectKw('from'); const key = expectIdString(); return { type: 'saveGame', key }; }
      if (isKw('Load')) { next(); expectKw('from'); const key = expectIdString(); return { type: 'loadGame', key }; }
      if (isKw('Block')) { next(); expectKw('Button'); const id = expectIdString(); return { type: 'blockButton', id }; }
      if (isKw('Open')) { next(); expectKw('Button'); const id = expectIdString(); return { type: 'openButton', id }; }
      if (isKw('Wait')) { next(); const n = expect('NUMBER').value; if (n < 0) throw new Error('wait N: N >= 0'); const unit = next().value; if (unit !== 'sec') throw new Error("Expected 'sec'"); return { type: 'wait', seconds: n }; }
      if (isKw('Call')) { next(); const path = expectDoubleString('Call path'); const args = []; while (!isOp(':') && !isOp(';') && !isOp('}') && peek().type !== 'EOF') args.push(parseExpr()); return { type: 'call', path, args }; }
      if (isKw('Frame')) { next(); return { type: 'frame' }; }
      if (isKw('Prop')) { next(); const path = expectDoubleString('Prop path'); const expr = parseExpr(); return { type: 'prop', path, expr }; }
      if (isKw('GetProp')) { next(); const name = expect('ID').value; const path = expectDoubleString('GetProp path'); return { type: 'getProp', name, path }; }
      if (isKw('Canvas')) { next(); const id = expectIdString(); return { type: 'canvas', id }; }

      // ---- Variable mutations / assignments ----
      if (t.type === 'ID') {
        const name = next().value;

        if (isOp('[')) {
          next();
          const idx = parseExpr();
          expect('OP', ']');
          if (isOp('=')) {
            next();
            const rhs = parseExpr();
            return { type: 'indexAssign', name, index: idx, rhs };
          }
          if (isOp('+') || isOp('-') || isOp('*') || isOp('/')) {
            const op = next().value;
            const rhs = parseExpr();
            return { type: 'indexMutate', name, index: idx, op, rhs };
          }
          throw new Error('After ' + name + '[...] expected =, +, -, *, / (line ' + t.line + ')');
        }

        if (isKw('add')) {
          next();
          const rhs = parseExpr();
          return { type: 'arrayAdd', name, rhs };
        }

        if (isKw('remove')) {
          next();
          const count = expect('NUMBER').value;
          if (count < 0) throw new Error('remove N: N >= 0');
          return { type: 'arrayRemove', name, count };
        }

        if (isOp('+') || isOp('-') || isOp('*') || isOp('/')) { const op = next().value; const rhs = parseExpr(); return { type: 'mutate', name, op, rhs }; }
        if (isOp('=')) { next(); const rhs = parseExpr(); return { type: 'assign', name, rhs }; }
        throw new Error('After ' + name + ' expected =, +, -, *, /, [, add, remove (line ' + t.line + ')');
      }
      throw new Error("Unknown action '" + t.value + "' (line " + t.line + ')');
    }

    function parseFunction() {
      // zfn
      next();
      const name = expect('ID').value;
      expect('OP', '{');
      const blocks = [];
      while (!isOp('}') && peek().type !== 'EOF') {
        let event = null;

        if (isKw('At') || (isKw('Compare') && !isCompareActionAhead())) {
          event = parseEvent();
          expectSep('event');
        } else {
          event = { kind: 'load' };
        }

        const actions = [];
        while (!isOp('}') && peek().type !== 'EOF') {
          if (isKw('At')) break;
          if (isKw('Compare') && !isCompareActionAhead()) break;

          actions.push(parseAction());

          if (isOp(':') || isOp(';')) { next(); continue; }
          if (isOp(',')) { next(); continue; }
          if (isOp('}') || peek().type === 'EOF' || isKw('At') || (isKw('Compare') && !isCompareActionAhead())) break;
          throw new Error('Expected ":" separator (line ' + peek().line + ')');
        }
        blocks.push({ event, actions });
      }
      expect('OP', '}');
      return { name, blocks };
    }

    const program = { vars: [], functions: [] };
    while (peek().type !== 'EOF') {
      // zav name = expr;
      if (isKw('zav')) { next(); const name = expect('ID').value; expect('OP', '='); const value = parseExpr(); expect('OP', ';'); program.vars.push({ name, value }); continue; }
      // zfn name { ... }
      if (isKw('zfn')) { program.functions.push(parseFunction()); continue; }
      const t = peek();
      throw new Error("Expected 'zav' or 'zfn', got '" + t.value + "' (line " + t.line + ')');
    }
    return program;
  }

  function genExpr(e) {
    switch (e.type) {
      case 'Num': return JSON.stringify(e.value);
      case 'Str': return JSON.stringify(e.value);
      case 'Bool': return e.value ? 'true' : 'false';
      case 'Var': return '__za_' + e.name;
      case 'Array': return '[' + e.items.map(genExpr).join(', ') + ']';
      case 'Index': return '(' + genExpr(e.target) + '[' + genExpr(e.index) + '])';
      case 'Input': return '(document.getElementById(' + JSON.stringify(e.id) + ')?.value ?? "")';
      case 'Number': return '(Number(' + genExpr(e.arg) + ') || 0)';
      case 'Length': return '((Array.isArray(' + genExpr(e.arg) + ') ? ' + genExpr(e.arg) + '.length : String(' + genExpr(e.arg) + ').length))';
      case 'Join': return '((Array.isArray(' + genExpr(e.arr) + ') ? ' + genExpr(e.arr) + '.join(' + genExpr(e.sep) + ') : String(' + genExpr(e.arr) + ')))';
      case 'Short': return '(function(__n){ __n = Number(' + genExpr(e.arg) + ') || 0; var __a = Math.abs(__n); if (__a < 1000) return String(Math.floor(__n)); var __u = ["K","M","B","T","Qa","Qi"]; var __i = -1; do { __n /= 1000; __i++; } while (Math.abs(__n) >= 1000 && __i < __u.length - 1); return (Math.round(__n * 10) / 10) + __u[__i]; })()';
      case 'Unary': return '(' + e.op + genExpr(e.arg) + ')';
      case 'Bin': { const op = e.op === '==' ? '===' : e.op === '!=' ? '!==' : e.op === '~=' ? '==' : e.op; return '(' + genExpr(e.left) + ' ' + op + ' ' + genExpr(e.right) + ')'; }
      default: throw new Error('Unknown expression: ' + e.type);
    }
  }

  function genAction(a, indent, g) {
    const pad = '  '.repeat(indent);
    g = g || genExpr;
    switch (a.type) {
      case 'mutate': {
        const ref = '__za_' + a.name; const rhs = g(a.rhs);
        if (a.op === '+') return pad + ref + ' = (Number(' + ref + ') || 0) + (' + rhs + ');';
        if (a.op === '-') return pad + '{ const __l = (Number(' + ref + ') || 0); const __r = Number(' + rhs + ') || 0; ' + ref + ' = Math.max(0, __l - __r); }';
        if (a.op === '*') return pad + ref + ' = (Number(' + ref + ') || 0) * (' + rhs + ');';
        if (a.op === '/') return pad + '{ const __l = (Number(' + ref + ') || 0); const __r = Number(' + rhs + ') || 0; if (__r !== 0) ' + ref + ' = __l / __r; }';
        throw new Error('Unknown operation: ' + a.op);
      }
      case 'assign': return pad + '__za_' + a.name + ' = (' + g(a.rhs) + ');';
      case 'indexAssign': return pad + '{ const __arr = __za_' + a.name + '; if (Array.isArray(__arr)) __arr[' + g(a.index) + '] = (' + g(a.rhs) + '); else console.warn("[Zava] Not an array: ' + a.name + '"); }';
      case 'indexMutate': {
        const idx = g(a.index); const rhs = g(a.rhs); const arr = '__za_' + a.name;
        if (a.op === '+') return pad + '{ const __arr = ' + arr + '; if (Array.isArray(__arr)) { const __i = ' + idx + '; __arr[__i] = (Number(__arr[__i]) || 0) + (' + rhs + '); } }';
        if (a.op === '-') return pad + '{ const __arr = ' + arr + '; if (Array.isArray(__arr)) { const __i = ' + idx + '; const __l = (Number(__arr[__i]) || 0); const __r = Number(' + rhs + ') || 0; __arr[__i] = Math.max(0, __l - __r); } }';
        if (a.op === '*') return pad + '{ const __arr = ' + arr + '; if (Array.isArray(__arr)) { const __i = ' + idx + '; __arr[__i] = (Number(__arr[__i]) || 0) * (' + rhs + '); } }';
        if (a.op === '/') return pad + '{ const __arr = ' + arr + '; if (Array.isArray(__arr)) { const __i = ' + idx + '; const __l = (Number(__arr[__i]) || 0); const __r = Number(' + rhs + ') || 0; if (__r !== 0) __arr[__i] = __l / __r; } }';
        throw new Error('Unknown operation: ' + a.op);
      }
      case 'arrayAdd': return pad + '{ if (Array.isArray(__za_' + a.name + ')) __za_' + a.name + '.push(' + g(a.rhs) + '); else console.warn("[Zava] Not an array: ' + a.name + '"); }';
      case 'arrayRemove': {
        const arr = '__za_' + a.name; const n = a.count;
        if (n === 0) return pad + '{ if (Array.isArray(' + arr + ')) ' + arr + '.pop(); }';
        return pad + '{ const __arr = ' + arr + '; if (Array.isArray(__arr)) __arr.splice(Math.max(0, __arr.length - ' + n + '), ' + n + '); }';
      }
      case 'if': {
        const cond = g(a.cond);
        const body = a.actions.map(x => genAction(x, indent + 1, g)).join('\n');
        let out = pad + 'if (' + cond + ') {\n' + body + '\n' + pad + '}';
        if (a.elseActions && a.elseActions.length) {
          out += ' else {\n' + a.elseActions.map(x => genAction(x, indent + 1, g)).join('\n') + '\n' + pad + '}';
        }
        return out;
      }
      case 'changeText': return pad + '{ const __el = document.getElementById(' + JSON.stringify(a.id) + '); if (__el) __el.textContent = (' + g(a.expr) + '); else console.warn("[Zava] No #' + a.id + '"); }';
      case 'screen': return pad + '{ document.querySelectorAll(".screen").forEach(__e => __e.style.display = "none"); const __el = document.getElementById(' + JSON.stringify(a.id) + '); if (__el) __el.style.display = ""; }';
      case 'style': return pad + '{ const __el = document.getElementById(' + JSON.stringify(a.id) + '); if (__el) __el.style[' + JSON.stringify(a.prop) + '] = (' + g(a.expr) + '); }';
      case 'sound': return pad + 'try { new Audio(' + JSON.stringify(a.src) + ').play(); } catch(e) {}';
      case 'goTo': return pad + 'window.location.href = ' + JSON.stringify(a.url) + ';';
      case 'random': {
        const ref = '__za_' + a.name; const minE = g(a.min); const maxE = g(a.max);
        return pad + '{ const __min = Math.floor(Number(' + minE + ') || 0); const __max = Math.floor(Number(' + maxE + ') || 0); const __lo = __min < __max ? __min : __max; const __hi = __min < __max ? __max : __min; ' + ref + ' = Math.floor(Math.random() * (__hi - __lo + 1)) + __lo; }';
      }
      case 'alert': return pad + 'alert(' + g(a.expr) + ');';
      case 'log': return pad + 'console.log(' + g(a.expr) + ');';
      case 'wait': return pad + 'await new Promise(r => setTimeout(r, ' + (a.seconds * 1000) + '));';
      case 'saveGame': return pad + 'try { localStorage.setItem(' + JSON.stringify(a.key) + ', JSON.stringify(window.__ZAVA__ || {})); } catch(e) {}';
      case 'loadGame': return pad + '{ try { const __s = JSON.parse(localStorage.getItem(' + JSON.stringify(a.key) + ') || "null"); if (__s) { window.__ZAVA__ = window.__ZAVA__ || {}; Object.assign(window.__ZAVA__, __s); } } catch(e) {} }';
      case 'blockButton': return pad + '{ const __el = document.getElementById(' + JSON.stringify(a.id) + '); if (__el) __el.disabled = true; }';
      case 'openButton': return pad + '{ const __el = document.getElementById(' + JSON.stringify(a.id) + '); if (__el) __el.disabled = false; }';
      case 'call': {
        const args = a.args.map(g).join(', ');
        return pad + '{ try { const __p = ' + JSON.stringify(a.path) + '.split("."); let __o = window; for (let __i = 0; __i < __p.length - 1; __i++) __o = __o[__p[__i]]; const __fn = __o[__p[__p.length - 1]]; if (typeof __fn === "function") __fn.call(__o' + (args ? ', ' + args : '') + '); } catch(e) { console.warn("[Zava] Call", e); } }';
      }
      case 'prop': return pad + '{ try { const __p = ' + JSON.stringify(a.path) + '.split("."); let __o = window; for (let __i = 0; __i < __p.length - 1; __i++) __o = __o[__p[__i]]; __o[__p[__p.length - 1]] = ' + g(a.expr) + '; } catch(e) {} }';
      case 'getProp': return pad + '{ try { const __p = ' + JSON.stringify(a.path) + '.split("."); let __o = window; for (let __i = 0; __i < __p.length - 1; __i++) __o = __o[__p[__i]]; __za_' + a.name + ' = __o[__p[__p.length - 1]]; } catch(e) {} }';
      case 'frame': return pad + '';
      case 'canvas': return pad + '{ let __c = document.getElementById(' + JSON.stringify(a.id) + '); if (!__c) { __c = document.createElement("canvas"); __c.id = ' + JSON.stringify(a.id) + '; document.body.appendChild(__c); } __c.width = innerWidth; __c.height = innerHeight; }';
      default: throw new Error('Unknown action: ' + a.type);
    }
  }

  function collectVars(program) { return new Set(program.vars.map(v => v.name)); }
  function makeGenExpr(declared) {
    function g(e) {
      switch (e.type) {
        case 'Num': return JSON.stringify(e.value);
        case 'Str': return JSON.stringify(e.value);
        case 'Bool': return e.value ? 'true' : 'false';
        case 'Var': return declared.has(e.name) ? '__za_' + e.name : '(window.__ZAVA__[' + JSON.stringify(e.name) + '] ?? 0)';
        case 'Array': return '[' + e.items.map(g).join(', ') + ']';
        case 'Index': return '(' + g(e.target) + '[' + g(e.index) + '])';
        case 'Input': return '(document.getElementById(' + JSON.stringify(e.id) + ')?.value ?? "")';
        case 'Number': return '(Number(' + g(e.arg) + ') || 0)';
        case 'Length': return '((Array.isArray(' + g(e.arg) + ') ? ' + g(e.arg) + '.length : String(' + g(e.arg) + ').length))';
        case 'Join': return '((Array.isArray(' + g(e.arr) + ') ? ' + g(e.arr) + '.join(' + g(e.sep) + ') : String(' + g(e.arr) + ')))';
        case 'Short': return '(function(__n){ __n = Number(' + g(e.arg) + ') || 0; var __a = Math.abs(__n); if (__a < 1000) return String(Math.floor(__n)); var __u = ["K","M","B","T","Qa","Qi"]; var __i = -1; do { __n /= 1000; __i++; } while (Math.abs(__n) >= 1000 && __i < __u.length - 1); return (Math.round(__n * 10) / 10) + __u[__i]; })()';
        case 'Unary': return '(' + e.op + g(e.arg) + ')';
        case 'Bin': { const op = e.op === '==' ? '===' : e.op === '!=' ? '!==' : e.op === '~=' ? '==' : e.op; return '(' + g(e.left) + ' ' + op + ' ' + g(e.right) + ')'; }
        default: throw new Error('Unknown expression: ' + e.type);
      }
    }
    return g;
  }

  function generate(program) {
    const declared = collectVars(program);
    const genExpr2 = makeGenExpr(declared);
    const lines = ['"use strict";', '', 'window.__ZAVA__ = window.__ZAVA__ || {};'];

    // Сначала — геттеры/сеттеры для всех zav-переменных, чтобы ссылки между ними работали.
    for (const v of program.vars) {
      const safe = '__za_' + v.name;
      lines.push('window.__ZAVA__[' + JSON.stringify(v.name) + '] = 0;');
      lines.push('try { Object.defineProperty(window, ' + JSON.stringify(safe) + ', {');
      lines.push('  get: () => window.__ZAVA__[' + JSON.stringify(v.name) + '],');
      lines.push('  set: (v) => { window.__ZAVA__[' + JSON.stringify(v.name) + '] = v; },');
      lines.push('  configurable: true');
      lines.push('}); } catch (e) { window[' + JSON.stringify(safe) + '] = window.__ZAVA__[' + JSON.stringify(v.name) + ']; }');
    }
    lines.push('');
    // Затем — присваивания по порядку.
    for (const v of program.vars) lines.push('window.__ZAVA__[' + JSON.stringify(v.name) + '] = ' + genExpr2(v.value) + ';');
    lines.push('');

    const bindings = [];
    for (const fn of program.functions) {
      for (let bi = 0; bi < fn.blocks.length; bi++) {
        const b = fn.blocks[bi];
        const fnName = '__zf_' + fn.name + '_' + bi;
        const hasAwait = b.actions.some(a => a.type === 'wait');
        const body = b.actions.map(a => genAction(a, 1, genExpr2)).join('\n');
        lines.push('', (hasAwait ? 'async ' : '') + 'function ' + fnName + '() {', body, '}');
        const ev = b.event;
        if (ev.kind === 'click') bindings.push('{ const __el = document.getElementById(' + JSON.stringify(ev.id) + '); if (__el) { __el.style.touchAction = "manipulation"; __el.addEventListener("click", ' + fnName + '); } else console.warn("[Zava] No element #' + ev.id + '"); }');
        else if (ev.kind === 'input') bindings.push('{ const __el = document.getElementById(' + JSON.stringify(ev.id) + '); if (__el) __el.addEventListener("input", ' + fnName + '); }');
        else if (ev.kind === 'every') bindings.push('window.__ZAVA_TIMERS__ = window.__ZAVA_TIMERS__ || []; window.__ZAVA_TIMERS__.push(setInterval(' + fnName + ', ' + (ev.seconds * 1000) + '));');
        else if (ev.kind === 'load') bindings.push('if (document.readyState === "complete") queueMicrotask(' + fnName + '); else window.addEventListener("load", ' + fnName + ');');
        else if (ev.kind === 'frame') bindings.push('window.__ZAVA_FRAMES__ = window.__ZAVA_FRAMES__ || []; (function __loop_' + fnName + '() { ' + fnName + '(); window.__ZAVA_FRAMES__.push(requestAnimationFrame(__loop_' + fnName + ')); })();');
        else if (ev.kind === 'compare') bindings.push('window.__ZAVA_WATCHERS__ = window.__ZAVA_WATCHERS__ || []; (function(){ let __prev = false; window.__ZAVA_WATCHERS__.push(setInterval(function(){ const __now = !!(' + genExpr2(ev.cond) + '); if (__now && !__prev) ' + fnName + '(); __prev = __now; }, 50)); })();');
      }
    }
    if (bindings.length) lines.push('', bindings.join('\n'));

    return lines.join('\n') + '\n';
  }

  function translate(source) { return generate(parse(lex(source))); }

  const Zava = {
    translate, lex, parse, generate, version: '1.0.0',
    stopAll() {
      if (Array.isArray(window.__ZAVA_TIMERS__)) { window.__ZAVA_TIMERS__.forEach(clearInterval); window.__ZAVA_TIMERS__ = []; }
      if (Array.isArray(window.__ZAVA_WATCHERS__)) { window.__ZAVA_WATCHERS__.forEach(clearInterval); window.__ZAVA_WATCHERS__ = []; }
      if (Array.isArray(window.__ZAVA_FRAMES__)) { window.__ZAVA_FRAMES__.forEach(cancelAnimationFrame); window.__ZAVA_FRAMES__ = []; }
    },
    get(name) { return (window.__ZAVA__ || {})[name]; },
    set(name, v) { window.__ZAVA__ = window.__ZAVA__ || {}; window.__ZAVA__[name] = v; }
  };

  function processZavaScripts() {
    const scripts = document.querySelectorAll('script[type="text/zava"], script[type="text/zav"]');
    const compiled = [];
    scripts.forEach((script, index) => {
      const source = script.textContent || '';
      if (!source.trim()) return;
      const name = script.id || script.dataset.name || ('script[' + index + ']');
      try {
        const js = translate(source);
        script.style.display = 'none';
        const s = document.createElement('script');
        s.textContent = js; s.dataset.zava = '1';
        (script.parentNode || document.body).insertBefore(s, script.nextSibling);
        compiled.push({ name, source, js });
        console.log('[Zava] OK ' + name);
      } catch (err) {
        console.error('[Zava] Error ' + name + ': ' + err.message);
        showBanner('Error [' + name + ']: ' + err.message, '#3a0010');
      }
    });
    root.Zava.__compiled = compiled;
    return compiled;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = Zava;
  else {
    root.Zava = Zava;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', processZavaScripts);
      else processZavaScripts();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);