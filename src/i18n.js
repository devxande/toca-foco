import { PT_BR } from './locales/pt-BR.js';
import { EN } from './locales/en.js';

const LOCALES = {
  'pt-BR': PT_BR,
  en: EN,
};

let currentLang = 'pt-BR';

export function initI18n(lang = 'pt-BR') {
  currentLang = LOCALES[lang] ? lang : 'pt-BR';
  return currentLang;
}

export function setLang(lang) {
  currentLang = LOCALES[lang] ? lang : 'pt-BR';
  return currentLang;
}

export function getLang() {
  return currentLang;
}

export function t(key, params = {}) {
  const dict = LOCALES[currentLang] || PT_BR;
  const fallback = PT_BR[key] !== undefined ? PT_BR[key] : key;
  let value = dict[key] !== undefined ? dict[key] : fallback;

  if (typeof value === 'string' && params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replaceAll(`{${k}}`, String(v));
    }
  }
  return value;
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const txt = t(key);
    if (typeof txt === 'string') el.textContent = txt;
  });

  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    const txt = t(key);
    if (typeof txt === 'string') el.title = txt;
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    const txt = t(key);
    if (typeof txt === 'string') el.placeholder = txt;
  });
}
