(function() {
  'use strict';

  var keys = HIRAGANA_STORAGE_KEYS;
  var MAX_SELECTION_LENGTH = 400;
  var POPUP_SPACING = 8;

  var state = {
    enabled: true,
    settings: cloneDefaults(),
    popup: null,
    lastSelectionText: '',
    pointerInsidePopup: false,
    initialized: false
  };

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

  function applySettingsToPopup() {
    if (!state.popup) return;

    state.popup.style.setProperty('--hg-panel-bg', state.settings.panelBackgroundColor);
    state.popup.style.setProperty('--hg-panel-opacity', String(state.settings.panelOpacity));
    state.popup.style.setProperty('--hg-text-color', state.settings.textColor);
    state.popup.style.setProperty('--hg-kanji-color', state.settings.kanjiColor);
    state.popup.style.setProperty('--hg-furigana-color', state.settings.furiganaColor);
    state.popup.style.setProperty('--hg-text-size', state.settings.textFontSize + 'px');
    state.popup.style.setProperty('--hg-ruby-size', state.settings.rubyFontSize + 'px');
    state.popup.style.maxWidth = state.settings.maxWidth + 'px';
  }

  function getSelectionData() {
    var selection = window.getSelection ? window.getSelection() : null;
    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    var text = selection.toString();
    if (!text || !text.trim()) {
      return null;
    }

    if (text.length > MAX_SELECTION_LENGTH) {
      return null;
    }

    var range = selection.getRangeAt(0);
    var rect = range.getBoundingClientRect();

    if (!rect || rect.width === 0 || rect.height === 0) {
      return null;
    }

    return {
      text: text,
      rect: rect
    };
  }

  function getPopupElementFromTarget(target) {
    if (!target) return null;
    var node = target instanceof Element ? target : target.parentElement;
    if (!node) return null;
    return node.closest('.hg-panel');
  }

  function closePopup() {
    if (state.popup && state.popup.parentNode) {
      state.popup.parentNode.removeChild(state.popup);
    }
    state.popup = null;
    state.lastSelectionText = '';
  }

  function positionPopup(rect) {
    if (!state.popup) return;

    var popup = state.popup;
    popup.style.visibility = 'hidden';
    popup.style.left = '0px';
    popup.style.top = '0px';

    var popupRect = popup.getBoundingClientRect();
    var top = rect.top - popupRect.height - POPUP_SPACING;

    if (top < POPUP_SPACING) {
      top = rect.bottom + POPUP_SPACING;
    }

    var left = rect.left + (rect.width - popupRect.width) / 2;
    if (left < POPUP_SPACING) {
      left = POPUP_SPACING;
    }

    var maxLeft = window.innerWidth - popupRect.width - POPUP_SPACING;
    if (left > maxLeft) {
      left = maxLeft;
    }

    popup.style.left = Math.round(left) + 'px';
    popup.style.top = Math.round(top) + 'px';
    popup.style.visibility = 'visible';
  }

  function buildPopup(html, rect) {
    closePopup();

    var panel = document.createElement('div');
    panel.className = 'hg-panel';

    var content = document.createElement('div');
    content.className = 'hg-content';
    content.innerHTML = html;

    panel.appendChild(content);

    panel.addEventListener('mousedown', function() {
      state.pointerInsidePopup = true;
    }, false);

    document.body.appendChild(panel);
    state.popup = panel;
    applySettingsToPopup();
    positionPopup(rect);
  }

  function onMouseDown(event) {
    state.pointerInsidePopup = Boolean(getPopupElementFromTarget(event.target));
  }

  function onSelectionChange() {
    if (!state.enabled) return;
    if (state.pointerInsidePopup) return;
    closePopup();
  }

  function onViewportChange() {
    if (!state.enabled) return;
    if (!state.popup) return;

    var selected = getSelectionData();
    if (!selected) {
      closePopup();
      return;
    }

    positionPopup(selected.rect);
  }

  function onMouseUp() {
    if (!state.enabled) return;
    if (state.pointerInsidePopup) {
      state.pointerInsidePopup = false;
      return;
    }

    var selected = getSelectionData();
    if (!selected) {
      closePopup();
      return;
    }

    if (selected.text === state.lastSelectionText && state.popup) {
      positionPopup(selected.rect);
      return;
    }

    chrome.runtime.sendMessage({
      type: 'hiragana:getFurigana',
      text: selected.text
    }, function(response) {
      if (chrome.runtime.lastError) {
        return;
      }

      var currentSelection = getSelectionData();
      if (!currentSelection) {
        closePopup();
        return;
      }

      if (currentSelection.text !== selected.text) {
        return;
      }

      var html = response && response.html ? response.html : '';
      if (!html) {
        closePopup();
        return;
      }

      state.lastSelectionText = currentSelection.text;
      buildPopup(html, currentSelection.rect);
    });
  }

  function addInteractionListeners() {
    window.addEventListener('mousedown', onMouseDown, false);
    window.addEventListener('mouseup', onMouseUp, false);
    document.addEventListener('selectionchange', onSelectionChange, false);
    window.addEventListener('resize', onViewportChange, true);
    window.addEventListener('scroll', onViewportChange, true);
  }

  function removeInteractionListeners() {
    window.removeEventListener('mousedown', onMouseDown, false);
    window.removeEventListener('mouseup', onMouseUp, false);
    document.removeEventListener('selectionchange', onSelectionChange, false);
    window.removeEventListener('resize', onViewportChange, true);
    window.removeEventListener('scroll', onViewportChange, true);
  }

  function applyEnabledState(enabled) {
    if (enabled) {
      if (!state.enabled) {
        state.enabled = true;
        addInteractionListeners();
      }
      return;
    }

    if (state.enabled) {
      state.enabled = false;
      removeInteractionListeners();
      closePopup();
    }
  }

  function hydrateFromStorage() {
    chrome.storage.local.get([keys.enabled, keys.settings], function(items) {
      if (chrome.runtime.lastError) {
        if (!state.initialized) {
          state.initialized = true;
          state.enabled = true;
          addInteractionListeners();
        }
        return;
      }

      state.settings = mergeSettings(items[keys.settings]);
      applySettingsToPopup();

      var enabled = true;
      if (typeof items[keys.enabled] === 'boolean') {
        enabled = items[keys.enabled];
      }

      if (!state.initialized) {
        state.initialized = true;
        state.enabled = enabled;
        if (enabled) {
          addInteractionListeners();
        }
      } else {
        applyEnabledState(enabled);
      }
    });
  }

  function requestInitialState(attempt) {
    chrome.runtime.sendMessage({
      type: 'hiragana:getState'
    }, function(response) {
      if (chrome.runtime.lastError) {
        if (attempt < 6) {
          setTimeout(function() {
            requestInitialState(attempt + 1);
          }, 200);
        } else {
          hydrateFromStorage();
        }
        return;
      }

      var enabled = response && typeof response.enabled === 'boolean' ? response.enabled : true;
      state.settings = mergeSettings(response ? response.settings : null);

      if (!state.initialized) {
        state.initialized = true;
        state.enabled = enabled;
        if (enabled) {
          addInteractionListeners();
        }
      } else {
        applyEnabledState(enabled);
      }

      applySettingsToPopup();
    });
  }

  chrome.runtime.onMessage.addListener(function(request) {
    if (!request || !request.type) return;

    if (request.type === 'hiragana:setEnabled') {
      applyEnabledState(Boolean(request.enabled));
      chrome.storage.local.set({
        hiraganaEnabled: Boolean(request.enabled)
      });
    }
  });

  chrome.storage.onChanged.addListener(function(changes, areaName) {
    if (areaName !== 'local') return;

    if (changes[keys.settings]) {
      state.settings = mergeSettings(changes[keys.settings].newValue);
      applySettingsToPopup();
      onViewportChange();
    }

    if (changes[keys.enabled]) {
      applyEnabledState(Boolean(changes[keys.enabled].newValue));
    }
  });

  requestInitialState(0);
})();
