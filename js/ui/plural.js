// Count words in copy: {name|one|many} picks the form for the number that name fills in
export const pickCounts = (template, valueOf) =>
  template.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (match, name, one, many) => {
    const value = valueOf(name);
    if (value === undefined || value === null) return match;
    return Math.abs(Number(String(value).replace(/[^\d.-]/g, ''))) === 1 ? one : many;
  });

// A or an by the sound of the next word, for filled-in copy
const AN_SOUND = /^(?:hour|honest|honou?r|heir|[aeiou])/i;
const A_SOUND = /^(?:one|once|uni|use|usu|ut[ei]|eu|ewe|ur[ai]|uk)/i;
const article = (lead, word) => {
  const an = AN_SOUND.test(word) && !A_SOUND.test(word);
  const capital = lead.charAt(0) === 'A';
  return an ? (capital ? 'An' : 'an') : capital ? 'A' : 'a';
};
export const withArticles = (text) =>
  String(text)
    .replace(/\b(a|an)(\s+)([A-Za-z][\w'-]*)/g, (match, lead, space, word) => `${article(lead, word)}${space}${word}`)
    .replace(/(^|[.!?:]\s+|\()(A|An)(\s+)([A-Za-z][\w'-]*)/g, (match, before, lead, space, word) => `${before}${article(lead, word)}${space}${word}`);
