/*
 * Keeps the site current with each published release - no page edits needed.
 *
 *   Download links + version label : version.json on the releases repo (the same file the
 *                                    app's own updater trusts)
 *   Release notes                  : the body of each GitHub release
 *
 * Everything already written in the HTML stays as the fallback: if GitHub can't be reached,
 * the page looks exactly as it did and the download links still go to the latest release.
 * Release text is only ever inserted as text, never as HTML.
 */
(function () {
  'use strict';

  var REPO = 'contactinfinitysolutionsllc-ops/infinityguard-releases';
  var MANIFEST = 'https://raw.githubusercontent.com/' + REPO + '/main/version.json';
  var RELEASES = 'https://api.github.com/repos/' + REPO + '/releases?per_page=30';
  var DOWNLOAD_PREFIX = 'https://github.com/' + REPO + '/releases/download/';

  function parts(v) { return String(v).replace(/^v/, '').split('.').map(Number); }
  function newer(a, b) {
    var x = parts(a), y = parts(b);
    for (var i = 0; i < 3; i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  }
  function isVersion(v) { return /^\d+\.\d+\.\d+$/.test(v); }

  function getJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* Markdown emphasis, code and links reduced to their text. */
  function plain(s) {
    return s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').trim();
  }

  function group(label) {
    var wrap = el('div', 'change-group');
    var head = el('div', 'change-group-label');
    head.appendChild(el('div', 'group-dot fix'));
    head.appendChild(el('span', 'label-fix', label));
    var list = el('ul', 'change-list');
    wrap.appendChild(head);
    wrap.appendChild(list);
    return { wrap: wrap, list: list };
  }

  /* Release body -> the same groups and items the hand-written entries use. */
  function renderBody(markdown, into) {
    var current = null, footnotes = [];
    function item(title, text) {
      if (!current) { current = group("What's new"); into.appendChild(current.wrap); }
      var li = el('li', 'change-item fix');
      if (title) li.appendChild(el('strong', '', title));
      if (text) li.appendChild(document.createTextNode((title ? ' ' : '') + text));
      current.list.appendChild(li);
    }
    String(markdown || '').replace(/\r/g, '').split(/\n{2,}/).forEach(function (block) {
      var para = [];
      function flush() {
        if (!para.length) return;
        var s = para.join(' ').trim();
        para = [];
        var lead = /^\*\*(.+?)\*\*\s*(.*)$/.exec(s);
        if (/^\*[^*].*\*$/.test(s)) footnotes.push(s.slice(1, -1));
        else if (lead) item(plain(lead[1]), plain(lead[2]));
        else item('', plain(s));
      }
      block.split('\n').forEach(function (line) {
        var heading = /^(#{1,6})\s+(.*)$/.exec(line);
        var bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
        if (/^\s*-{3,}\s*$/.test(line)) { flush(); }
        else if (heading) {
          flush();
          if (heading[1].length > 1) { current = group(plain(heading[2])); into.appendChild(current.wrap); }
        } else if (bullet) {
          flush();
          var lead = /^\*\*(.+?)\*\*\s*(.*)$/.exec(bullet[1]);
          if (lead) item(plain(lead[1]), plain(lead[2]));
          else item('', plain(bullet[1]));
        } else if (line.trim()) { para.push(line.trim()); }
      });
      flush();
    });
    footnotes.forEach(function (f) {
      var n = el('p', 'change-item', plain(f));
      into.appendChild(n);
    });
  }

  function renderRelease(rel, latest) {
    var box = el('div', 'release');
    var header = el('div', 'release-header');
    var left = el('div');
    left.appendChild(el('div', 'release-version', 'v' + rel.version));
    var meta = el('div', 'release-meta');
    var date = new Date(rel.date);
    if (!isNaN(date)) {
      meta.appendChild(el('div', 'release-date', date.toLocaleDateString('en-US',
        { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })));
    }
    meta.appendChild(el('div', latest ? 'release-badge latest' : 'release-badge',
      latest ? 'Latest · Windows App' : 'Windows App'));
    left.appendChild(meta);
    header.appendChild(left);
    if (rel.url && rel.url.indexOf(DOWNLOAD_PREFIX) === 0) {
      var a = el('a', 'release-dl', '⬇ Download v' + rel.version);
      a.href = rel.url;
      header.appendChild(a);
    }
    box.appendChild(header);
    renderBody(rel.body, box);
    return box;
  }

  function showReleases(marker, list) {
    var floor = marker.getAttribute('data-newer-than');
    var written = {};
    var badges = [];
    document.querySelectorAll('.release').forEach(function (r) {
      var v = r.querySelector('.release-version');
      if (v) written[v.textContent.trim().replace(/^v/, '')] = true;
      var b = r.querySelector('.release-badge.latest');
      if (b && /Windows App/.test(b.textContent)) badges.push(b);
    });
    var fresh = list.filter(function (r) {
      return isVersion(r.version) && newer(r.version, floor) && !written[r.version];
    }).sort(function (a, b) { return newer(a.version, b.version) ? -1 : 1; });
    if (!fresh.length) return;
    fresh.forEach(function (r, i) {
      marker.parentNode.insertBefore(renderRelease(r, i === 0), marker);
    });
    badges.forEach(function (b) { b.className = 'release-badge'; b.textContent = 'Windows App'; });
  }

  var manifest = getJson(MANIFEST).then(function (m) {
    if (!m || !isVersion(m.version)) throw new Error('bad manifest');
    return m;
  });

  manifest.then(function (m) {
    document.querySelectorAll('[data-ig-version]').forEach(function (n) {
      n.textContent = 'v' + m.version;
    });
    if (String(m.download_url).indexOf(DOWNLOAD_PREFIX) === 0) {
      document.querySelectorAll('[data-ig-download]').forEach(function (a) {
        a.href = m.download_url;
      });
    }
  }).catch(function () { /* keep what the page already says */ });

  var marker = document.getElementById('ig-releases');
  if (marker) {
    getJson(RELEASES).then(function (all) {
      showReleases(marker, all.filter(function (r) { return !r.draft && !r.prerelease; })
        .map(function (r) {
          var v = String(r.tag_name).replace(/^v/, '');
          var exe = (r.assets || []).filter(function (a) {
            return a.name === 'InfinityGuard_Setup_' + v + '.exe';
          })[0];
          return { version: v, date: r.published_at, body: r.body,
                   url: exe && exe.browser_download_url };
        }));
    }).catch(function () {
      /* The API limits anonymous visitors; version.json still carries the newest notes. */
      manifest.then(function (m) {
        showReleases(marker, [{ version: m.version, date: m.released_at,
                                body: m.release_notes, url: m.download_url }]);
      }).catch(function () {});
    });
  }
})();
