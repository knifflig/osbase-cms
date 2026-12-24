// A language's name in that language ('Deutsch', 'English'), for language switchers; the code itself
// when it is not a language tag (a bad `lang` from the CMS must not break the header).
export function languageName(locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    // RangeError: not a language tag
    return locale;
  }
}
