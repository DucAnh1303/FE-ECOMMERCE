import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, getLanguage } from '../api/gatewayClient';
import { vi } from './vi';
import { en } from './en';

const DICTIONARIES = { vi, en };
export const SUPPORTED_LANGUAGES = ['vi', 'en'];

const I18nContext = createContext(null);

function lookup(dict, key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), dict);
}

/** Thay {name} trong chuỗi bằng params.name. */
function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    params[name] === undefined || params[name] === null ? match : String(params[name])
  );
}

/**
 * Text tĩnh của FE (tiêu đề, nhãn, nút). Message lỗi do BE trả về đã được dịch theo
 * Accept-Language (gatewayClient đọc cùng localStorage key), FE chỉ hiển thị lại.
 */
export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(getLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Tab khác đổi ngôn ngữ → đổi theo (không tải lại trang, phiên đăng nhập giữ nguyên)
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key !== LANGUAGE_STORAGE_KEY) return;
      setLangState(SUPPORTED_LANGUAGES.includes(e.newValue) ? e.newValue : DEFAULT_LANGUAGE);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  /**
   * Đổi ngôn ngữ tại chỗ, KHÔNG tải lại trang: tải lại sẽ khởi động lại luồng xác thực
   * (validate/refresh token) và có thể cắt ngang một lần refresh đang chạy → refresh token cũ
   * bị BE coi là dùng lại → thu hồi phiên, user bị đăng xuất.
   * Dữ liệu BE (tên danh mục, message, trạng thái...) trả theo Accept-Language: App dựng lại các
   * trang theo `lang` (key) để chúng gọi lại API với ngôn ngữ mới. Giỏ hàng, token, route giữ nguyên.
   */
  const setLang = useCallback(
    (next) => {
      const value = SUPPORTED_LANGUAGES.includes(next) ? next : DEFAULT_LANGUAGE;
      if (value === lang) return;
      localStorage.setItem(LANGUAGE_STORAGE_KEY, value);
      setLangState(value);
    },
    [lang]
  );

  const t = useCallback(
    (key, params) => {
      const value = lookup(DICTIONARIES[lang], key) ?? lookup(DICTIONARIES[DEFAULT_LANGUAGE], key);
      if (typeof value !== 'string') {
        if (import.meta.env.DEV) console.warn(`[i18n] Thiếu key: ${key}`);
        return key;
      }
      return interpolate(value, params);
    },
    [lang]
  );

  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const value = useMemo(() => ({ lang, setLang, t, locale }), [lang, setLang, t, locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n phải nằm trong <I18nProvider>');
  return ctx;
}

/** Hàm dịch: t('cart.title'), t('order.countdown', { time: '04:59' }). */
export function useT() {
  return useI18n().t;
}
