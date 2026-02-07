(function() {
  'use strict';

  var keys = HIRAGANA_STORAGE_KEYS;
  var defaults = HIRAGANA_DEFAULT_SETTINGS;

  var elements = {
    enabled: document.getElementById('enabled'),
    panelBackgroundColor: document.getElementById('panelBackgroundColor'),
    panelBackgroundColorValue: document.getElementById('panelBackgroundColorValue'),
    panelOpacity: document.getElementById('panelOpacity'),
    panelOpacityValue: document.getElementById('panelOpacityValue'),
    textColor: document.getElementById('textColor'),
    textColorValue: document.getElementById('textColorValue'),
    kanjiColor: document.getElementById('kanjiColor'),
    kanjiColorValue: document.getElementById('kanjiColorValue'),
    furiganaColor: document.getElementById('furiganaColor'),
    furiganaColorValue: document.getElementById('furiganaColorValue'),
    textFontSize: document.getElementById('textFontSize'),
    textFontSizeValue: document.getElementById('textFontSizeValue'),
    rubyFontSize: document.getElementById('rubyFontSize'),
    rubyFontSizeValue: document.getElementById('rubyFontSizeValue'),
    maxWidth: document.getElementById('maxWidth'),
    maxWidthValue: document.getElementById('maxWidthValue'),
    reset: document.getElementById('reset'),
    preview: document.getElementById('previewContent'),
    status: document.getElementById('status')
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(defaults));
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

  function renderStatus(message) {
    elements.status.textContent = message;
    window.clearTimeout(renderStatus.timerId);
    renderStatus.timerId = window.setTimeout(function() {
      elements.status.textContent = '';
    }, 1200);
  }

  function setOutputs(settings) {
    elements.panelBackgroundColorValue.textContent = formatHexColor(settings.panelBackgroundColor);
    elements.textColorValue.textContent = formatHexColor(settings.textColor);
    elements.kanjiColorValue.textContent = formatHexColor(settings.kanjiColor);
    elements.furiganaColorValue.textContent = formatHexColor(settings.furiganaColor);
    elements.textFontSizeValue.textContent = settings.textFontSize + ' px';
    elements.rubyFontSizeValue.textContent = settings.rubyFontSize + ' px';
    elements.maxWidthValue.textContent = settings.maxWidth + ' px';
    elements.panelOpacityValue.textContent = Math.round(settings.panelOpacity * 100) + '%';
  }

  function formatHexColor(value) {
    return String(value || '').toUpperCase();
  }

  function applyPreview(settings) {
    elements.preview.style.background = settings.panelBackgroundColor;
    elements.preview.style.opacity = String(settings.panelOpacity);
    elements.preview.style.color = settings.textColor;
    elements.preview.style.fontSize = settings.textFontSize + 'px';
    elements.preview.style.maxWidth = settings.maxWidth + 'px';

    var rubyNodes = elements.preview.querySelectorAll('ruby');
    for (var i = 0; i < rubyNodes.length; i += 1) {
      rubyNodes[i].style.color = settings.kanjiColor;
    }

    var rtNodes = elements.preview.querySelectorAll('rt');
    for (var j = 0; j < rtNodes.length; j += 1) {
      rtNodes[j].style.color = settings.furiganaColor;
      rtNodes[j].style.fontSize = settings.rubyFontSize + 'px';
    }
  }

  function readFromInputs() {
    return {
      panelBackgroundColor: elements.panelBackgroundColor.value,
      textColor: elements.textColor.value,
      kanjiColor: elements.kanjiColor.value,
      furiganaColor: elements.furiganaColor.value,
      textFontSize: Number(elements.textFontSize.value),
      rubyFontSize: Number(elements.rubyFontSize.value),
      maxWidth: Number(elements.maxWidth.value),
      panelOpacity: Number(elements.panelOpacity.value) / 100
    };
  }

  function applyToInputs(settings, enabled) {
    elements.enabled.checked = enabled;
    elements.panelBackgroundColor.value = settings.panelBackgroundColor;
    elements.textColor.value = settings.textColor;
    elements.kanjiColor.value = settings.kanjiColor;
    elements.furiganaColor.value = settings.furiganaColor;
    elements.textFontSize.value = String(settings.textFontSize);
    elements.rubyFontSize.value = String(settings.rubyFontSize);
    elements.maxWidth.value = String(settings.maxWidth);
    elements.panelOpacity.value = String(Math.round(settings.panelOpacity * 100));

    setOutputs(settings);
    applyPreview(settings);
  }

  function persistSettings() {
    var nextSettings = mergeSettings(readFromInputs());
    var enabled = Boolean(elements.enabled.checked);

    applyToInputs(nextSettings, enabled);

    chrome.storage.local.set({
      hiraganaEnabled: enabled,
      hiraganaSettings: nextSettings
    }, function() {
      if (chrome.runtime.lastError) {
        renderStatus('Failed to save settings');
        return;
      }
      renderStatus('Settings saved');
    });
  }

  function bindEvents() {
    var watchedIds = [
      'enabled',
      'panelBackgroundColor',
      'panelOpacity',
      'textColor',
      'kanjiColor',
      'furiganaColor',
      'textFontSize',
      'rubyFontSize',
      'maxWidth'
    ];

    for (var i = 0; i < watchedIds.length; i += 1) {
      var id = watchedIds[i];
      elements[id].addEventListener('input', persistSettings, false);
      elements[id].addEventListener('change', persistSettings, false);
    }

    elements.reset.addEventListener('click', function() {
      applyToInputs(cloneDefaults(), true);
      persistSettings();
    }, false);
  }

  function hydrate() {
    chrome.storage.local.get([keys.enabled, keys.settings], function(items) {
      var enabled = true;
      if (typeof items[keys.enabled] === 'boolean') {
        enabled = items[keys.enabled];
      }

      var settings = mergeSettings(items[keys.settings]);
      applyToInputs(settings, enabled);
    });
  }

  bindEvents();
  hydrate();
})();
