(function(root) {
  'use strict';

  var DEFAULT_SETTINGS = {
    panelBackgroundColor: '#111112',
    textColor: '#39E80D',
    kanjiColor: '#39E80D',
    furiganaColor: '#fff',
    textFontSize: 15,
    rubyFontSize: 12,
    maxWidth: 520,
    panelOpacity: 0.96
  };

  root.HIRAGANA_STORAGE_KEYS = {
    enabled: 'hiraganaEnabled',
    settings: 'hiraganaSettings'
  };

  root.HIRAGANA_DEFAULT_SETTINGS = DEFAULT_SETTINGS;
})(typeof self !== 'undefined' ? self : this);
