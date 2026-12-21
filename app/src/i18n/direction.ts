// Writing direction of a language, for <html dir>. Intl.Locale#getTextInfo (Node 24+, current browsers)
// knows it; older runtimes only have the textInfo property or neither, hence the fallback list.
const rtlLanguages = new Set(['ar', 'ckb', 'dv', 'fa', 'he', 'ps', 'sd', 'ug', 'ur', 'yi']);

type WithTextInfo = Intl.Locale & {
  getTextInfo?: () => { direction?: string };
  textInfo?: { direction?: string };
};

export function textDirection(locale: string): 'ltr' | 'rtl' {
  let l: WithTextInfo;
  try {
    l = new Intl.Locale(locale);
  } catch {
    // not a language tag (a bad `lang` from the CMS): left to right
    return 'ltr';
  }
  const direction = l.getTextInfo?.().direction ?? l.textInfo?.direction;
  if (direction === 'rtl' || direction === 'ltr') return direction;
  return rtlLanguages.has(l.language) ? 'rtl' : 'ltr';
}
