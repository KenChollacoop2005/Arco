// Count words in copy: {name|one|many} picks the form for the number that name fills in
export const pickCounts = (template, valueOf) =>
  template.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (match, name, one, many) => {
    const value = valueOf(name);
    if (value === undefined || value === null) return match;
    return Math.abs(Number(String(value).replace(/[^\d.-]/g, ''))) === 1 ? one : many;
  });
