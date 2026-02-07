(function() {
  'use strict';

  var keys = HIRAGANA_STORAGE_KEYS;
  var actionApi = chrome.browserAction || chrome.action;

  var state = {
    enabled: true,
    settings: cloneDefaults(),
    tokenizer: null,
    tokenizerReady: false,
    tokenizerError: null,
    pendingResponses: []
  };

  var dictionaryPaths = [
    'vendor/kuromoji/dict/',
    '/vendor/kuromoji/dict/'
  ];

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(HIRAGANA_DEFAULT_SETTINGS));
  }

  function sanitizeNumber(value, min, max, fallback) {
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    if (parsed < min) return min;
    if (parsed > max) return max;
    return parsed;
  }

  function mergeSettings(value) {
    var merged = cloneDefaults();
    if (!value || typeof value !== 'object') {
      return merged;
    }

    if (typeof value.panelBackgroundColor === 'string') {
      merged.panelBackgroundColor = value.panelBackgroundColor;
    }
    if (typeof value.textColor === 'string') {
      merged.textColor = value.textColor;
    }
    if (typeof value.kanjiColor === 'string') {
      merged.kanjiColor = value.kanjiColor;
    }
    if (typeof value.furiganaColor === 'string') {
      merged.furiganaColor = value.furiganaColor;
    }
    if (typeof value.rubyColor === 'string') {
      if (typeof value.kanjiColor !== 'string') {
        merged.kanjiColor = value.rubyColor;
      }
      if (typeof value.furiganaColor !== 'string') {
        merged.furiganaColor = value.rubyColor;
      }
    }

    merged.textFontSize = sanitizeNumber(value.textFontSize, 10, 40, merged.textFontSize);
    merged.rubyFontSize = sanitizeNumber(value.rubyFontSize, 8, 36, merged.rubyFontSize);
    merged.maxWidth = sanitizeNumber(value.maxWidth, 220, 960, merged.maxWidth);
    merged.panelOpacity = sanitizeNumber(value.panelOpacity, 0.25, 1, merged.panelOpacity);

    return merged;
  }

  function setIcon(enabled) {
    if (!actionApi || typeof actionApi.setIcon !== 'function') return;
    var iconPath = enabled ? 'img/on.svg' : 'img/off.svg';
    actionApi.setIcon({
      path: {
        16: iconPath,
        32: iconPath,
        48: iconPath
      }
    });

    if (typeof actionApi.setTitle === 'function') {
      actionApi.setTitle({
        title: enabled ? 'Hiragana (Enabled)' : 'Hiragana (Disabled)'
      });
    }
  }

  function sendEnabledToTab(tabId) {
    if (typeof tabId !== 'number') return;

    chrome.tabs.sendMessage(tabId, {
      type: 'hiragana:setEnabled',
      enabled: state.enabled
    }, function() {
      if (chrome.runtime.lastError) {
        // No active content script in this tab/frame.
      }
    });
  }

  function loadPersistedState() {
    chrome.storage.local.get([keys.enabled, keys.settings], function(items) {
      if (chrome.runtime.lastError) {
        state.enabled = true;
        state.settings = cloneDefaults();
        setIcon(state.enabled);
        return;
      }

      if (typeof items[keys.enabled] === 'boolean') {
        state.enabled = items[keys.enabled];
      } else {
        state.enabled = true;
        chrome.storage.local.set({
          hiraganaEnabled: true
        });
      }

      state.settings = mergeSettings(items[keys.settings]);

      if (typeof items[keys.settings] !== 'object') {
        chrome.storage.local.set({
          hiraganaSettings: state.settings
        });
      }

      setIcon(state.enabled);
    });
  }

  function initializeTokenizer(pathIndex) {
    if (pathIndex >= dictionaryPaths.length) {
      state.tokenizerError = 'Failed to load dictionary.';
      flushPendingResponses();
      return;
    }

    kuromoji.builder({
      dicPath: dictionaryPaths[pathIndex]
    }).build(function(err, tokenizer) {
      if (err) {
        console.warn('Tokenizer init failed for path:', dictionaryPaths[pathIndex], err);
        initializeTokenizer(pathIndex + 1);
        return;
      }

      state.tokenizer = tokenizer;
      state.tokenizerReady = true;
      state.tokenizerError = null;
      flushPendingResponses();
    });
  }

  function flushPendingResponses() {
    if (state.pendingResponses.length === 0) {
      return;
    }

    var pending = state.pendingResponses.splice(0, state.pendingResponses.length);
    for (var i = 0; i < pending.length; i += 1) {
      var item = pending[i];
      if (!state.tokenizerReady) {
        item.sendResponse({ html: '' });
        continue;
      }
      item.sendResponse({ html: buildFuriganaHtml(item.text) });
    }
  }

  function toHiragana(value) {
    return value.replace(/[\u30a1-\u30f6]/g, function(match) {
      return String.fromCharCode(match.charCodeAt(0) - 0x60);
    });
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, function(match) {
      switch (match) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        case "'":
          return '&#39;';
        default:
          return match;
      }
    });
  }

  function buildLineHtml(line) {
    var tokens = state.tokenizer.tokenize(line);
    var hasRuby = false;
    var html = '';

    for (var i = 0; i < tokens.length; i += 1) {
      var token = tokens[i];
      var surface = token.surface_form || '';
      var reading = token.reading || '';

      if (!surface) {
        continue;
      }

      if (reading && reading !== '*') {
        var note = toHiragana(reading);
        var plain = toHiragana(surface);

        if (note !== plain) {
          var start = 0;
          while (start < note.length && start < plain.length && note[start] === plain[start]) {
            start += 1;
          }

          var prefix = surface.slice(0, start);
          var suffixSurface = surface.slice(start);
          var suffixNote = note.slice(start);

          if (prefix) {
            html += escapeHtml(prefix);
          }

          if (suffixSurface && suffixNote) {
            html += '<ruby class="hg-ruby"><rb>' + escapeHtml(suffixSurface) + '</rb><rt>' + escapeHtml(suffixNote) + '</rt></ruby>';
            hasRuby = true;
            continue;
          }
        }
      }

      html += escapeHtml(surface);
    }

    return {
      html: html,
      hasRuby: hasRuby
    };
  }

  function buildFuriganaHtml(text) {
    if (!text || !state.tokenizerReady) {
      return '';
    }

    var lines = String(text).split(/\r\n|\r|\n/);
    var htmlLines = [];
    var hasRuby = false;

    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      if (!line.trim()) {
        htmlLines.push('');
        continue;
      }

      var result = buildLineHtml(line);
      htmlLines.push(result.html);
      if (result.hasRuby) {
        hasRuby = true;
      }
    }

    if (!hasRuby) {
      return '';
    }

    return htmlLines.join('<br>');
  }

  function handleGetFuriganaRequest(text, sendResponse) {
    if (!text) {
      sendResponse({ html: '' });
      return;
    }

    if (state.tokenizerReady) {
      sendResponse({ html: buildFuriganaHtml(text) });
      return;
    }

    if (state.tokenizerError) {
      sendResponse({ html: '' });
      return;
    }

    state.pendingResponses.push({
      text: text,
      sendResponse: sendResponse
    });
  }

  function toggleEnabled(tab) {
    state.enabled = !state.enabled;
    setIcon(state.enabled);

    chrome.storage.local.set({
      hiraganaEnabled: state.enabled
    });

    if (tab && typeof tab.id === 'number') {
      sendEnabledToTab(tab.id);
    }
  }

  if (actionApi && actionApi.onClicked) {
    actionApi.onClicked.addListener(toggleEnabled);
  }

  chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if (!request || !request.type) {
      return;
    }

    switch (request.type) {
      case 'hiragana:getState':
        sendResponse({
          enabled: state.enabled,
          settings: state.settings
        });
        return;
      case 'hiragana:getFurigana':
        handleGetFuriganaRequest(request.text, sendResponse);
        return true;
      case 'hiragana:checkEnabled':
        if (sender && sender.tab) {
          sendEnabledToTab(sender.tab.id);
        }
        return;
      default:
        return;
    }
  });

  chrome.storage.onChanged.addListener(function(changes, areaName) {
    if (areaName !== 'local') {
      return;
    }

    if (changes[keys.enabled]) {
      state.enabled = Boolean(changes[keys.enabled].newValue);
      setIcon(state.enabled);
    }

    if (changes[keys.settings]) {
      state.settings = mergeSettings(changes[keys.settings].newValue);
    }
  });

  chrome.runtime.onInstalled.addListener(function() {
    loadPersistedState();
  });

  loadPersistedState();
  initializeTokenizer(0);
})();
