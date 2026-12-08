/* A tiny in-memory filesystem for the site's terminals.
   seed: nested object. A function is a read-only site file (called with out to print itself),
   an object is a read-only site directory. Visitors can add their own files and folders;
   those are kept in localStorage so they survive a reload. */
window.TermFS = function(seed, opts){
  opts = opts || {};
  var KEY = 'kfs', root = dir(1), cwd = [], out = function(){};
  function dir(ro){ return { d: 1, k: {}, ro: ro }; }
  function e(s){ out(s, 'd'); }
  function ok(n){ return /^[\w.\-]{1,40}$/.test(n) && n !== '.' && n !== '..'; }
  (function add(n, o){ Object.keys(o).forEach(function(name){ var v = o[name]; if (typeof v === 'function') n.k[name] = { show: v, ro: 1 }; else { n.k[name] = dir(1); add(n.k[name], v); } }); })(root, seed);

  function parts(p){
    p = String(p).replace(/^\/home\/kushal(\/|$)/, '~/');
    var a = (p.charAt(0) === '/' || p.charAt(0) === '~') ? [] : cwd.slice();
    p.replace(/^~/, '').split('/').forEach(function(s){ if (!s || s === '.') return; if (s === '..') a.pop(); else a.push(s); });
    return a;
  }
  function key(n, name){ if (n.k[name]) return name; var l = name.toLowerCase(); return Object.keys(n.k).filter(function(x){ return x.toLowerCase() === l; })[0]; }
  function at(a){ var n = root; for (var i = 0; i < a.length; i++){ if (!n.d) return null; var k = key(n, a[i]); if (!k) return null; a[i] = k; n = n.k[k]; } return n; }
  function find(name){ var hit = null, l = String(name).toLowerCase(); (function w(n){ Object.keys(n.k).forEach(function(k){ var c = n.k[k]; if (!hit && !c.d && c.ro && k.toLowerCase() === l) hit = c; if (c.d) w(c); }); })(root); return hit; }
  function slot(t, c){ var p = parts(t), name = p.pop(), par = at(p); if (!name) { e(c + ': ' + t + ': not allowed'); return null; } if (!par || !par.d) { e(c + ': ' + t + ': no such directory'); return null; } return { par: par, name: key(par, name) || name, path: p.concat(name) }; }
  function text(n){ if (!n.show) return n.t || ''; var L = []; n.show(function(s){ L.push(s); }); return L.join('\n'); }
  function save(){ try { var L = []; (function w(n, p){ Object.keys(n.k).forEach(function(k){ var c = n.k[k], q = p.concat(k); if (!c.ro) L.push([q, c.d ? null : c.t || '']); if (c.d) w(c, q); }); })(root, []); localStorage.setItem(KEY, JSON.stringify(L.slice(0, 200))); } catch (x) {} }
  try { (JSON.parse(localStorage.getItem(KEY)) || []).forEach(function(r){ var q = r[0].slice(), name = q.pop(), par = at(q); if (par && par.d && ok(name) && !par.k[name]) par.k[name] = r[1] === null ? dir(0) : { t: String(r[1]).slice(0, 4000) }; }); } catch (x) {}
  function fix(){ while (cwd.length && !at(cwd.slice())) cwd.pop(); }
  function write(t, s, append, c){
    var q = slot(t, c); if (!q) return; var n = q.par.k[q.name];
    if (n && n.d) return e(c + ': ' + t + ': is a directory');
    if (n && n.ro) return e(c + ': ' + t + ': read-only. that one is part of the site.');
    if (!n) { if (!ok(q.name)) return e(c + ': ' + q.name + ': use letters, digits, . _ -'); n = q.par.k[q.name] = { t: '' }; }
    n.t = ((append && n.t ? n.t + '\n' : '') + s).slice(0, 4000); save();
  }
  function place(src, dst, c, move){
    var sp = parts(src), n = at(sp); if (!n) return e(c + ': ' + src + ': no such file or directory');
    if (move && n.ro) return e(c + ': ' + src + ': read-only. that one is part of the site.');
    if (n.d && !move) return e(c + ': ' + src + ': is a directory');
    if (!sp.length) return e(c + ': not allowed');
    var dp = parts(dst), dn = at(dp), name;
    if (dn && dn.d) { name = sp[sp.length - 1]; } else { name = dp.pop(); dn = at(dp); }
    if (!dn || !dn.d) return e(c + ': ' + dst + ': no such directory');
    if (!name || !ok(name)) return e(c + ': ' + (name || dst) + ': use letters, digits, . _ -');
    if (move && n.d && dp.concat(name).slice(0, sp.length).join('/') === sp.join('/')) return e(c + ': cannot move a directory into itself');
    var ex = dn.k[key(dn, name) || name]; if (ex && (ex.ro || ex.d)) return e(c + ': ' + dst + ': ' + (ex.d ? 'is a directory' : 'read-only'));
    if (move) { var par = at(sp.slice(0, -1)); delete par.k[sp[sp.length - 1]]; dn.k[name] = n; } else dn.k[name] = { t: text(n).slice(0, 4000) };
    fix(); save();
  }
  function tree(n, pre){ var ks = Object.keys(n.k); ks.forEach(function(k, i){ var last = i === ks.length - 1, c = n.k[k]; out(pre + (last ? '└── ' : '├── ') + k + (c.d ? '/' : '')); if (c.d) tree(c, pre + (last ? '    ' : '│   ')); }); }

  var H = {
    pwd: function(){ out('/home/kushal' + (cwd.length ? '/' + cwd.join('/') : '')); },
    cd: function(a){
      var t = a[0]; if (!t) { cwd = []; return; }
      var p = parts(t), n = at(p);
      if (!n) return e('cd: ' + t + ': no such directory' + (opts.cdHint ? opts.cdHint(t) : ''));
      if (!n.d) return e('cd: ' + t + ': not a directory' + (opts.cdHint ? opts.cdHint(t) : ''));
      cwd = p;
    },
    ls: function(a){
      if (!a.length) a = ['.'];
      a.forEach(function(t){
        var n = at(parts(t)); if (!n) return e('ls: ' + t + ': no such file or directory');
        if (!n.d) return out(t);
        var ks = Object.keys(n.k); if (a.length > 1) out(t + ':', 'd');
        if (ks.length) out(ks.map(function(k){ return k + (n.k[k].d ? '/' : ''); }).join('   ')); else e('(empty)');
      });
    },
    mkdir: function(a, f){
      if (!a.length) return e('mkdir: give the folder a name');
      a.forEach(function(t){
        var p = parts(t), n = root; if (!p.length) return e('mkdir: ' + t + ': already exists');
        for (var i = 0; i < p.length; i++){
          var last = i === p.length - 1, k = key(n, p[i]), c = k && n.k[k];
          if (c) { if (!c.d) return e('mkdir: ' + t + ': not a directory'); if (last && !f.p) return e('mkdir: ' + t + ': already exists'); n = c; continue; }
          if (!last && !f.p) return e('mkdir: ' + t + ': no such directory. try: mkdir -p ' + t);
          if (!ok(p[i])) return e('mkdir: ' + p[i] + ': use letters, digits, . _ -');
          n = n.k[p[i]] = dir(0);
        }
      }); save();
    },
    touch: function(a){ if (!a.length) return e('touch: give the file a name'); a.forEach(function(t){ var q = slot(t, 'touch'); if (!q || q.par.k[q.name]) return; if (!ok(q.name)) return e('touch: ' + q.name + ': use letters, digits, . _ -'); q.par.k[q.name] = { t: '' }; }); save(); },
    rm: function(a, f){
      if (!a.length) return e('rm: remove what?');
      a.forEach(function(t){
        var q = slot(t, 'rm'); if (!q) return; var n = q.par.k[q.name];
        if (!n) return e('rm: ' + t + ': no such file or directory');
        if (n.ro) return out('rm: ' + t + ': nice try. that one is part of the site.', 'c');
        if (n.d && !f.r && !f.R) return e('rm: ' + t + ': is a directory. use: rm -r ' + t);
        delete q.par.k[q.name];
      }); fix(); save();
    },
    rmdir: function(a){
      if (!a.length) return e('rmdir: remove what?');
      a.forEach(function(t){
        var q = slot(t, 'rmdir'); if (!q) return; var n = q.par.k[q.name];
        if (!n) return e('rmdir: ' + t + ': no such directory'); if (!n.d) return e('rmdir: ' + t + ': not a directory');
        if (n.ro) return out('rmdir: ' + t + ': nice try. that one is part of the site.', 'c');
        if (Object.keys(n.k).length) return e('rmdir: ' + t + ': not empty. use: rm -r ' + t);
        delete q.par.k[q.name];
      }); fix(); save();
    },
    cat: function(a){
      if (!a.length) return e('cat what? try: ls');
      a.forEach(function(t){
        var n = at(parts(t)) || find(t.replace(/^.*\//, ''));
        if (!n) return e('cat: ' + t + ': no such file');
        if (n.d && n.ro) return Object.keys(n.k).forEach(function(k){ var c = n.k[k]; if (c.show) c.show(out); });
        if (n.d) return e('cat: ' + t + ': is a directory. try: ls ' + t);
        if (n.show) n.show(out); else if (n.t) out(n.t);
      });
    },
    cp: function(a){ if (a.length < 2) return e('cp: cp <from> <to>'); place(a[0], a[1], 'cp', 0); },
    mv: function(a){ if (a.length < 2) return e('mv: mv <from> <to>'); place(a[0], a[1], 'mv', 1); },
    tree: function(a){ var p = parts(a[0] || '.'), n = at(p); if (!n || !n.d) return e('tree: ' + (a[0] || '.') + ': no such directory'); out(p.length ? p[p.length - 1] + '/' : '~'); tree(n, ''); },
    echo: function(a, f, line){
      var s = line.replace(/^\s*echo\s?/i, ''), m = s.match(/^(.*?)\s*(>>?)\s*(\S+)\s*$/);
      function unq(x){ return x.replace(/^(["'])(.*)\1$/, '$2'); }
      if (m) write(m[3], unq(m[1]), m[2] === '>>', 'echo'); else out(unq(s));
    }
  };

  return {
    has: function(c){ return !!H[c]; },
    names: function(){ return Object.keys(H); },
    exec: function(c, line, o){
      if (!H[c]) return false; out = o;
      var a = [], f = {}; line.trim().split(/\s+/).slice(1).forEach(function(x){ if (/^-[a-zA-Z]+$/.test(x)) x.slice(1).split('').forEach(function(ch){ f[ch] = 1; }); else a.push(x); });
      H[c](a, f, line); return true;
    },
    prompt: function(){ return '~' + (cwd.length ? '/' + cwd.join('/') : ''); },
    complete: function(tok){
      var i = tok.lastIndexOf('/'), dp = i < 0 ? '' : tok.slice(0, i + 1), base = tok.slice(i + 1).toLowerCase(), n = at(parts(dp || '.'));
      if (!n || !n.d) return [];
      return Object.keys(n.k).filter(function(k){ return k.toLowerCase().indexOf(base) === 0; }).map(function(k){ return dp + k + (n.k[k].d ? '/' : ''); });
    }
  };
};
