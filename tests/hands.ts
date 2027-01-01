/** Kinds from the usual notation: m, p and s are the suits, z1 to z7 are east to red. */
export const kinds = (text: string): number[] => [...text.matchAll(/(\d+)([mpsz])/g)]
  .flatMap(([, ranks, suit]) => [...ranks!].map(r => 'mpsz'.indexOf(suit!) * 9 + Number(r) - 1));
