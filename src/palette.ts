/**
 * 枝の色から、葉・札・枝肌の色を引く。
 * stages.ts が持つ色は「枝を見分けるための色」なので、そのまま広い面に塗ると浅い。
 * それぞれの色に近い実在の樹（松・真柏・銀杏・楓・藤）の葉色に寄せている。
 */
export interface Tones {
  /** 節と札。白い文字を載せるので、白との差を 4.5 倍以上にする */
  readonly mark: string;
  readonly leafDark: string;
  readonly leaf: string;
  readonly leafLight: string;
  readonly wood: string;
  readonly woodLight: string;
}

const MAIN: Tones = {
  mark: '#6f4a35',
  leafDark: '#2c4a3f',
  leaf: '#45695a',
  leafLight: '#7c9f8c',
  wood: '#64452f',
  woodLight: '#936f52',
};

const TONES: Readonly<Record<string, Tones>> = {
  // 幹（main）。枝肌は茶のまま、葉だけ松の深緑にする
  '#7d5740': MAIN,
  // develop
  '#6d8763': {
    mark: '#4f6b45',
    leafDark: '#4c6a43',
    leaf: '#74935f',
    leafLight: '#a9c08f',
    wood: '#6b5138',
    woodLight: '#977a59',
  },
  // feature
  '#ab8b4b': {
    mark: '#80622a',
    leafDark: '#94712f',
    leaf: '#c19c52',
    leafLight: '#e2c98a',
    wood: '#755534',
    woodLight: '#a17d54',
  },
  // fix / hotfix
  '#9c4b58': {
    mark: '#8f3f4d',
    leafDark: '#7f3341',
    leaf: '#ad5564',
    leafLight: '#d6929b',
    wood: '#6b4336',
    woodLight: '#99695a',
  },
  // 2 本目の feature
  '#7a6f80': {
    mark: '#655a6c',
    leafDark: '#5b5066',
    leaf: '#887c93',
    leafLight: '#b8aec2',
    wood: '#64503f',
    woodLight: '#917963',
  },
};

export function tonesOf(color: string | undefined): Tones {
  return (color && TONES[color]) || MAIN;
}
