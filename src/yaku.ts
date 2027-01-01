import type { Called, Win } from './core/score';

/** Kinds from the usual notation: m, p and s are the suits, and 1z to 7z are east to red. */
export const kindsOf = (text: string): number[] => [...text.matchAll(/(\d+)([mpsz])/g)].flatMap(([, ranks, suit]) => [...ranks!].map(r => 'mpsz'.indexOf(suit!) * 9 + Number(r) - 1));
/** `open` is what it counts when a set was called: 0 if it is none then. The last tile of `hand` is the one that wins. */
export type Entry = Readonly<{ name: string; reading: string; han: number; open: number; text: string; hand: string; called?: readonly Called[]; how?: Partial<Win> }>;
const at = (type: Called['type'], tile: string): Called => ({ type, kind: kindsOf(tile)[0]! });
const y = (name: string, reading: string, han: number, open: number, text: string, hand: string, how?: Partial<Win>, called?: readonly Called[]): Entry => ({ name, reading, han, open, text, hand, ...(how && { how }), ...(called && { called }) });

/** Every yaku of this game, with a hand that has it. The tests count these hands. */
export const YAKU: readonly Entry[] = [
  y('立直', 'リーチ', 1, 0, '鳴かずに聴牌し、1,000点を出して宣言します。', '123m456p22s678s99m9m', { riichi: 'riichi' }),
  y('一発', 'イッパツ', 1, 0, 'リーチしてから一巡のうちに、だれも鳴かないまま和了します。', '123m456p22s678s99m9m', { riichi: 'riichi', oneShot: true }),
  y('門前清自摸和', 'メンゼンツモ', 1, 0, '鳴かずに、自分で引いた牌で和了します。', '123m456p22s678s99m9m', { tsumo: true }),
  y('平和', 'ピンフ', 1, 0, '順子4つと、役牌でない雀頭。最後は両側で待ちます。', '234m567p22s456s67p8p'),
  y('断么九', 'タンヤオ', 1, 1, '2から8の数牌だけで作ります。', '234m555p88s456s67p8p'),
  y('役牌', 'ヤクハイ', 1, 1, '白・發・中、場の風、自分の風のどれかを3枚そろえます。', '234m678p99s123s55z5z'),
  y('一盃口', 'イーペーコー', 1, 0, '同じ順子を2つ作ります。', '223344m678p99s78s9s'),
  y('海底摸月・河底撈魚', 'ハイテイ・ホウテイ', 1, 1, '山の最後の牌をツモるか、その後の捨て牌でロンします。', '234m678p99s123s66s6s', { last: true, tsumo: true }),
  y('嶺上開花', 'リンシャンカイホウ', 1, 1, 'カンをして引いた牌で和了します。', '678p99s123s66s6s', { afterKan: true, tsumo: true }, [at('closed kan', '2m')]),
  y('槍槓', 'チャンカン', 1, 1, 'ほかの人がポンに加えてカンした牌で和了します。', '123m678p99s123s46s5s', { robbed: true }),
  y('ダブル立直', 'ダブルリーチ', 2, 0, '最初の自分の番で、だれも鳴く前にリーチします。', '123m456p22s678s99m9m', { riichi: 'double' }),
  y('七対子', 'チートイツ', 2, 0, '違う種類の対子を7つ集めます。', '1166m3388p55s11z7z7z'),
  y('三色同順', 'サンショクドウジュン', 2, 1, '同じ数の順子を、萬子・筒子・索子でそろえます。', '234m234p99m678s24s3s'),
  y('一気通貫', 'イッキツウカン', 2, 1, '1つの種類で、123・456・789を作ります。', '123456m222p88s79m8m'),
  y('混全帯么九', 'チャンタ', 2, 1, 'どの組にも1・9か字牌が入ります。', '123m789p111z99s78s9s'),
  y('対々和', 'トイトイ', 2, 2, '刻子を4つ作ります。', '888p44s99m9m', {}, [at('pon', '2m'), at('pon', '5s')]),
  y('三暗刻', 'サンアンコウ', 2, 2, '鳴かずにそろえた刻子を3つ作ります。', '222m555p888s99m45p6p'),
  y('三色同刻', 'サンショクドウコウ', 2, 2, '同じ数の刻子を、萬子・筒子・索子でそろえます。', '333m333p99m678p33s3s'),
  y('三槓子', 'サンカンツ', 2, 2, 'カンを3回します。', '99s67m8m', {}, [at('kan', '2m'), at('closed kan', '5p'), at('kan', '8s')]),
  y('混老頭', 'ホンロウトウ', 2, 2, '1・9と字牌だけで作ります。対々和か七対子も付きます。', '999p22z11s1s', {}, [at('pon', '1m'), at('pon', '5z')]),
  y('小三元', 'ショウサンゲン', 2, 2, '白・發・中のうち2つを刻子に、1つを雀頭にします。', '555666z77z234m67p8p'),
  y('混一色', 'ホンイツ', 3, 2, '1つの種類の数牌と、字牌だけで作ります。', '123567m111z55z78m9m'),
  y('純全帯么九', 'ジュンチャン', 3, 2, 'どの組にも1か9が入ります。', '123m789p111s99s78s9s'),
  y('二盃口', 'リャンペーコー', 3, 0, '一盃口の形を2組作ります。', '223344m667788p9s9s'),
  y('清一色', 'チンイツ', 6, 5, '1つの種類の数牌だけで作ります。', '1123344556789s1s'),
  y('国士無双', 'コクシムソウ', 13, 0, '1・9と字牌の13種類をすべて集め、どれか1つを2枚にします。', '19m19p19s1234567z1m'),
  y('四暗刻', 'スーアンコウ', 13, 0, '鳴かずに刻子を4つ作ります。', '222m555p888s333z9m9m'),
  y('大三元', 'ダイサンゲン', 13, 13, '白・發・中をすべて刻子にします。', '555666777z23m99p4m'),
  y('小四喜', 'ショウスーシー', 13, 13, '4つの風のうち3つを刻子に、1つを雀頭にします。', '111222333z44z23m4m'),
  y('大四喜', 'ダイスーシー', 13, 13, '4つの風をすべて刻子にします。', '111222333444z5m5m'),
  y('字一色', 'ツーイーソー', 13, 13, '字牌だけで作ります。', '111222555z66z77z7z'),
  y('緑一色', 'リューイーソー', 13, 13, '索子の2・3・4・6・8と發だけで作ります。', '223344666888s6z6z'),
  y('清老頭', 'チンロウトウ', 13, 13, '1と9だけで作ります。', '111m999m111p99s99p9p'),
  y('九蓮宝燈', 'チューレンポウトウ', 13, 0, '1つの種類で1112345678999を作り、同じ種類の1枚を加えます。', '1112345678999m5m'),
  y('四槓子', 'スーカンツ', 13, 13, 'カンを4回します。', '9m9m', {}, [at('kan', '2m'), at('closed kan', '5p'), at('kan', '8s'), at('kan', '3z')]),
  y('天和・地和', 'テンホウ・チーホウ', 13, 0, '最初に引いた牌で和了します。親なら天和、子なら地和です。', '234m678p99s123s66s6s', { first: true, tsumo: true }),
];
/** A hand of the list, as a win of the player in the south in the east round. */
export function winOf({ hand, called, how }: Entry): Win {
  const kinds = kindsOf(hand);
  return { kinds, tile: kinds.at(-1)!, tsumo: false, seatWind: 28, roundWind: 27, ...(called && { called }), ...how };
}
