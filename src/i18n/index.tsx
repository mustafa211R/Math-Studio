import React, { createContext, useContext } from 'react';
import { en, TranslationKey } from './en';
import { ar } from './ar';
import { DigitStyle, UiLanguage } from '../types/ide';

const EASTERN_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function formatDigits(value: string | number, style: DigitStyle): string {
  const str = String(value);
  if (style !== 'eastern-arabic') return str;
  return str.replace(/[0-9]/g, (d) => EASTERN_DIGITS[Number(d)]);
}

export function translate(lang: UiLanguage, key: TranslationKey): string {
  const dict = lang === 'ar' ? ar : en;
  return dict[key] ?? en[key] ?? key;
}

interface I18nContextValue {
  lang: UiLanguage;
  dir: 'ltr' | 'rtl';
  digitStyle: DigitStyle;
  t: (key: TranslationKey) => string;
  fd: (value: string | number) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  dir: 'ltr',
  digitStyle: 'western',
  t: (key) => en[key],
  fd: (v) => String(v),
});

export const I18nProvider: React.FC<{
  lang: UiLanguage;
  dir: 'ltr' | 'rtl';
  digitStyle: DigitStyle;
  children: React.ReactNode;
}> = ({ lang, dir, digitStyle, children }) => {
  const value: I18nContextValue = {
    lang,
    dir,
    digitStyle,
    t: (key) => translate(lang, key),
    fd: (v) => formatDigits(v, digitStyle),
  };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
