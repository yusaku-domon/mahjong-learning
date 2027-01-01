/** Load the bundled, OFL-licensed brush face before creating canvas textures. */
export const TILE_FONT = 'Mahjong Brush Subset';
export async function loadTileFont(): Promise<void> {
  try {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    const url = new URL('fonts/mahjong-brush.woff2', base);
    const face = new FontFace(TILE_FONT, `url("${url.href}")`);
    await face.load();
    document.fonts.add(face);
  } catch (error) {
    // Keep the table usable if the font cannot be downloaded.
    console.warn('牌の筆文字フォントを読み込めませんでした。', error);
  }
}
