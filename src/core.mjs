// 画面に依存しない処理（共有の解釈・地域とジャンルの判定・地図リンク・絞り込み）。
// ブラウザでもNodeのテストでも同じものが動く。

export const TYPES = [
  { id: 'shop', label: 'お店', short: 'お店', mark: '店' },
  { id: 'spot', label: '観光・スポット', short: '観光', mark: '観' },
  { id: 'stay', label: '宿', short: '宿', mark: '宿' },
  { id: 'event', label: 'イベント', short: 'イベント', mark: '催' },
];

// ジャンルは種類ごとに固定リスト。keywords は貼り付けた文章から自動判定するときの手がかり。
export const GENRES = {
  shop: [
    { id: 'ラーメン', keywords: ['ラーメン', '中華そば', 'らーめん', 'つけ麺', 'つけめん', '担々麺'] },
    { id: 'カフェ・喫茶', keywords: ['カフェ', '喫茶', 'コーヒー', '珈琲', 'cafe', 'ブランチ'] },
    { id: '居酒屋・バー', keywords: ['居酒屋', 'バー', '酒場', '角打ち', 'ビストロ', '日本酒', 'ワイン'] },
    { id: '和食・寿司', keywords: ['寿司', '鮨', '和食', '天ぷら', '定食', '割烹', '懐石', 'うなぎ', '鰻'] },
    { id: '洋食・イタリアン', keywords: ['イタリアン', 'パスタ', 'ピザ', '洋食', 'フレンチ', 'ハンバーグ', 'オムライス'] },
    { id: '焼肉・肉', keywords: ['焼肉', '焼き肉', 'ステーキ', 'お肉', '肉料理', 'ホルモン', '焼鳥', '焼き鳥'] },
    { id: '中華・アジア', keywords: ['中華', '餃子', '台湾', '韓国', 'タイ料理', 'ベトナム', 'エスニック'] },
    { id: 'カレー', keywords: ['カレー', 'スパイス'] },
    { id: 'うどん・そば', keywords: ['うどん', 'そば', '蕎麦'] },
    { id: 'パン・スイーツ', keywords: ['ベーカリー', 'パン屋', 'スイーツ', 'ケーキ', 'パフェ', 'かき氷', '洋菓子', '和菓子', 'ジェラート'] },
    { id: 'その他のお店', keywords: [] },
  ],
  spot: [
    { id: '公園・自然', keywords: ['公園', '自然', '森林', '湖', '滝', 'ハイキング', '登山', '海岸', 'ビーチ'] },
    { id: '神社・寺', keywords: ['神社', '寺', '御朱印', '大社', '八幡'] },
    { id: '美術館・博物館', keywords: ['美術館', '博物館', 'ミュージアム', '資料館', 'ギャラリー'] },
    { id: '温泉・銭湯', keywords: ['温泉', '銭湯', 'サウナ', '湯めぐり'] },
    { id: '絶景・展望', keywords: ['絶景', '展望', '夜景', '景色', 'フォトスポット'] },
    { id: '城・史跡', keywords: ['お城', '天守', '史跡', '古墳', '遺跡'] },
    { id: '街歩き・買い物', keywords: ['商店街', '街歩き', '散策', '古着', '雑貨', '市場', '商業施設'] },
    { id: '遊び・体験', keywords: ['遊園地', 'テーマパーク', '水族館', '動物園', '体験', 'アスレチック'] },
    { id: 'その他のスポット', keywords: [] },
  ],
  stay: [
    { id: 'ホテル', keywords: ['ホテル', 'hotel'] },
    { id: '旅館', keywords: ['旅館', '温泉宿', '湯宿', '老舗宿'] },
    { id: '民泊・ゲストハウス', keywords: ['民泊', 'ゲストハウス', '古民家', '一棟貸し', 'ヴィラ', 'villa'] },
    { id: 'キャンプ・グランピング', keywords: ['キャンプ', 'グランピング', 'コテージ', 'ロッジ'] },
    { id: 'その他の宿', keywords: [] },
  ],
  event: [
    { id: '祭り・花火', keywords: ['祭り', '花火', '縁日', '盆踊り'] },
    { id: '展示・アート', keywords: ['展示', '展覧会', '個展', 'アート', 'イルミネーション', 'ライトアップ'] },
    { id: '音楽・ライブ', keywords: ['ライブ', 'フェス', 'コンサート', '音楽'] },
    { id: 'マルシェ・市', keywords: ['マルシェ', 'フリマ', '蚤の市', '骨董市', '朝市', 'マーケット', '物産展'] },
    { id: '季節の花・景色', keywords: ['桜', '紅葉', 'バラ園', '藤の花', 'あじさい', '梅の花', '梅まつり', 'ひまわり', 'コスモス', '花畑'] },
    { id: 'その他のイベント', keywords: [] },
  ],
};

// ジャンルの色。bg＝タグの塗り、fg＝白地で読める文字色（店名に使う）、on＝塗りの上の文字色。
// オレンジ・緑は使わない。どれもくすませず、はっきりした色にしている。
export const PALETTE = {
  red: { bg: '#e0364f', fg: '#c3223b', on: '#ffffff' },
  maroon: { bg: '#9b2c3c', fg: '#8a2233', on: '#ffffff' },
  gold: { bg: '#ecc800', fg: '#7a6800', on: '#1a1400' },
  indigo: { bg: '#5b4bdb', fg: '#4535b8', on: '#ffffff' },
  cyan: { bg: '#0a9db0', fg: '#0a7080', on: '#ffffff' },
  pink: { bg: '#ec4899', fg: '#c42a7c', on: '#ffffff' },
  magenta: { bg: '#c026d3', fg: '#9a1aab', on: '#ffffff' },
  purple: { bg: '#8b3dff', fg: '#6a22de', on: '#ffffff' },
  blue: { bg: '#2f6fe0', fg: '#1f55b8', on: '#ffffff' },
  sky: { bg: '#0ea5e9', fg: '#0a6fa3', on: '#0b1f2e' },
  slate: { bg: '#64748b', fg: '#475569', on: '#ffffff' },
};

export const GENRE_COLOR = {
  'ラーメン': 'red', 'カフェ・喫茶': 'gold', '居酒屋・バー': 'indigo', '和食・寿司': 'cyan', '洋食・イタリアン': 'pink',
  '焼肉・肉': 'magenta', '中華・アジア': 'purple', 'カレー': 'blue', 'うどん・そば': 'sky', 'パン・スイーツ': 'maroon',
  '公園・自然': 'cyan', '神社・寺': 'maroon', '美術館・博物館': 'purple', '温泉・銭湯': 'pink', '絶景・展望': 'sky',
  '城・史跡': 'indigo', '街歩き・買い物': 'gold', '遊び・体験': 'magenta',
  'ホテル': 'blue', '旅館': 'maroon', '民泊・ゲストハウス': 'cyan', 'キャンプ・グランピング': 'gold',
  '祭り・花火': 'red', '展示・アート': 'purple', '音楽・ライブ': 'magenta', 'マルシェ・市': 'gold', '季節の花・景色': 'pink',
};

// ジャンル名 → { bg, fg, on }。未入力・その他は灰青。
export function genreColor(genre) {
  return PALETTE[GENRE_COLOR[genre]] || PALETTE.slate;
}

// 新しく保存した場所に最初から入れておく地域。
export const DEFAULT_PREF = '大阪府';

export const STATUSES = [
  { id: 'want', label: '行きたい' },
  { id: 'went', label: '行った' },
];

export const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県',
  '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
  '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県',
  '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];

// 県名が書かれていない投稿でも地域を当てられるように、よく出る地名だけ持つ。
const AREA_HINTS = [
  ['渋谷', '東京都', '渋谷区'], ['新宿', '東京都', '新宿区'], ['銀座', '東京都', '中央区'],
  ['浅草', '東京都', '台東区'], ['原宿', '東京都', '渋谷区'], ['表参道', '東京都', '港区'],
  ['六本木', '東京都', '港区'], ['下北沢', '東京都', '世田谷区'], ['吉祥寺', '東京都', '武蔵野市'],
  ['池袋', '東京都', '豊島区'], ['恵比寿', '東京都', '渋谷区'], ['中目黒', '東京都', '目黒区'],
  ['横浜', '神奈川県', '横浜市'], ['鎌倉', '神奈川県', '鎌倉市'], ['江ノ島', '神奈川県', '藤沢市'],
  ['箱根', '神奈川県', '箱根町'], ['梅田', '大阪府', '大阪市'], ['難波', '大阪府', '大阪市'],
  ['心斎橋', '大阪府', '大阪市'], ['天王寺', '大阪府', '大阪市'], ['京都駅', '京都府', '京都市'],
  ['祇園', '京都府', '京都市'], ['嵐山', '京都府', '京都市'], ['河原町', '京都府', '京都市'],
  ['神戸', '兵庫県', '神戸市'], ['三宮', '兵庫県', '神戸市'], ['奈良公園', '奈良県', '奈良市'],
  ['名古屋', '愛知県', '名古屋市'], ['栄', '愛知県', '名古屋市'], ['札幌', '北海道', '札幌市'],
  ['小樽', '北海道', '小樽市'], ['函館', '北海道', '函館市'], ['仙台', '宮城県', '仙台市'],
  ['金沢', '石川県', '金沢市'], ['広島', '広島県', '広島市'], ['博多', '福岡県', '福岡市'],
  ['天神', '福岡県', '福岡市'], ['那覇', '沖縄県', '那覇市'], ['軽井沢', '長野県', '軽井沢町'],
];

const TRACKING_PARAMS = /^(igsh|igshid|utm_.*|fbclid|ig_rid|img_index)$/i;

// 文章の中から最初のURLを取り出し、追跡用の余計なパラメータを消す。
export function extractUrl(text) {
  if (!text) return null;
  const m = String(text).match(/https?:\/\/[^\s<>"'「」『』（）()、，]+/i);
  if (!m) return null;
  let raw = m[0].replace(/[.,;:!?。、）)\]]+$/, '');
  try {
    const u = new URL(raw);
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) u.searchParams.delete(key);
    }
    u.hash = '';
    return u.toString().replace(/\?$/, '');
  } catch {
    return null;
  }
}

// 同じ投稿を二重に保存しないための比較用キー。
export function urlKey(url) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch {
    return String(url || '').trim().toLowerCase();
  }
}

// 共有メニューから開かれたときのURL（?title=&text=&url=）を解釈する。
export function parseShareParams(search) {
  const p = new URLSearchParams(search);
  const title = (p.get('title') || '').trim();
  const text = (p.get('text') || '').trim();
  const url = extractUrl(p.get('url')) || extractUrl(text) || extractUrl(title);
  if (!url) return null;
  // text からURLを除いた残りは、投稿の紹介文の可能性があるので控えておく。
  const rest = text.replace(/https?:\/\/\S+/g, '').trim();
  return { url, title, text: rest };
}

export function sourceLabel(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host.includes('instagram')) return 'Instagram';
    if (host.includes('tabelog')) return '食べログ';
    if (host.includes('google') || host.includes('goo.gl')) return 'Googleマップ';
    if (host === 'x.com' || host.includes('twitter')) return 'X';
    if (host.includes('tiktok')) return 'TikTok';
    return host;
  } catch {
    return 'リンク';
  }
}

export function normalizeCity(c) {
  return String(c || '').replace(/[\s　]+/g, '');
}

// 「店名：〇〇」「【〇〇】」「📍〇〇」のような書き方から名前を拾う（住所らしい行は除く）。
function detectName(src) {
  const clip = v => v.replace(/[\s　]+$/, '').replace(/^[\s　]+/, '').slice(0, 40);
  const LABEL = '(?:店名|店舗名|お店の名前|名称|スポット名|施設名|宿名|イベント名)';
  // 「店名：麺屋むさし」「【店名】麺屋むさし」「■店名 麺屋むさし」
  const labeled = src.match(new RegExp(`[【\\[■●▼▶︎◆◎・\\s]*${LABEL}[】\\]]?[ 　]*[:：]?[ 　]*([^\\n]+)`));
  if (labeled && clip(labeled[1])) return clip(labeled[1]);
  // 【麺屋むさし】（【住所】【営業時間】などの項目名は除く）
  const itemWords = /^(住所|アクセス|営業時間|定休日|電話|TEL|予約|場所|店名|MAP|map|メニュー|価格|料金|情報|お店情報|店舗情報)/;
  for (const m of src.matchAll(/【([^】\n]{2,30})】/g)) if (!itemWords.test(m[1])) return clip(m[1]);
  // 「麺屋むさし」『麺屋むさし』
  const quoted = src.match(/[「『]([^」』\n]{2,30})[」』]/);
  if (quoted) return clip(quoted[1]);
  const pin = src.match(/[📍📌][ 　]*([^\n]{2,40})/u);
  if (pin && !/[0-9０-９]/.test(pin[1]) && !PREFECTURES.some(p => pin[1].includes(p))) return clip(pin[1]);
  return null;
}

// 文字認識（OCR）の結果は、日本語の文字の間に空白が入りやすい。余計な空白と空行を整える。
export function cleanOcrText(text) {
  const cjk = '぀-ヿ一-鿿ー々０-９ー＠＃';
  return String(text || '')
    .replace(/\r/g, '')
    .replace(new RegExp(`(?<=[${cjk}])[ \\t　]+(?=[${cjk}])`, 'g'), '')
    .replace(/(?<=[0-9０-９])[ \t　]+(?=[0-9０-９\-－ー])|(?<=[\-－])[ \t　]+(?=[0-9０-９])/g, '')
    .replace(/[ \t　]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// 貼り付けた文章（投稿文・コメント・住所）から、種類・ジャンル・地域・住所の候補を出す。
export function detectFromText(text) {
  const src = String(text || '');
  const result = { type: null, genre: null, pref: null, city: null, address: null, name: null };
  if (!src.trim()) return result;

  // 地域：まず「東京都渋谷区…」のような住所表記を探し、なければ地名の手がかりで当てる。
  let found = null;
  for (const full of PREFECTURES) {
    const idx = src.indexOf(full);
    if (idx >= 0 && (!found || idx < found.idx)) found = { pref: full, idx, len: full.length };
  }
  if (!found) {
    for (const full of PREFECTURES) {
      if (full === '北海道') continue;
      const short = full.slice(0, -1);
      const idx = src.indexOf(short);
      if (idx >= 0 && (!found || idx < found.idx)) found = { pref: full, idx, len: short.length };
    }
  }
  if (found) {
    result.pref = found.pref;
    const after = src.slice(found.idx + found.len).replace(/^[\s　]+/, '');
    const cm = after.match(/^([぀-ヿ一-鿿々ヶ]{1,5}?(?:市|区|町|村))/);
    if (cm) result.city = cm[1];
    // 住所：県名から行末まで（数字を含むときだけ住所とみなす）。
    const lineEnd = src.indexOf('\n', found.idx);
    const line = src.slice(found.idx, lineEnd < 0 ? undefined : lineEnd).trim();
    // 空白で区切られた最初のまとまり（「東京都渋谷区道玄坂1-2-3」）を住所とみなす。
    const token = (line.match(/^[^\s　]+(?:[ 　]?[0-9０-９][0-9０-９\-－ー丁目番地号]*)*/) || [''])[0];
    if (/[0-9０-９一二三四五六七八九十]/.test(token) && /(市|区|町|村|郡)/.test(token)) {
      result.address = token.replace(/[ 　]/g, '').slice(0, 70);
    }
  } else {
    for (const [word, pref, city] of AREA_HINTS) {
      if (src.includes(word)) {
        result.pref = pref;
        result.city = city;
        break;
      }
    }
  }

  result.name = detectName(src);

  // ジャンル：手がかりの点数（言葉の長さの合計）が一番高いものを採る。同点なら判定しない。
  const lower = src.toLowerCase();
  const scores = [];
  for (const type of TYPES) {
    for (const g of GENRES[type.id]) {
      let n = 0;
      for (const k of g.keywords) if (lower.includes(k.toLowerCase())) n += k.length; // 長い言葉ほど強い手がかり
      if (n > 0) scores.push({ type: type.id, genre: g.id, n });
    }
  }
  scores.sort((a, b) => b.n - a.n);
  if (scores.length && (scores.length === 1 || scores[0].n > scores[1].n)) {
    result.type = scores[0].type;
    result.genre = scores[0].genre;
  }
  return result;
}

// Googleマップで開くリンク（無料・APIキー不要）。住所があれば住所、なければ名前と地域で検索。
export function mapsUrl(place) {
  const name = (place.name || '').trim();
  const address = (place.address || '').trim();
  const area = [place.pref, normalizeCity(place.city)].filter(Boolean).join('');
  const query = address ? [name, address].filter(Boolean).join(' ') : [name, area].filter(Boolean).join(' ');
  if (!query.trim()) return null;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
}

export function isOrganized(place) {
  return Boolean(place.pref && place.genre);
}

export function createPlace({ url, name = '', type = 'shop', memo = '', now = Date.now(), addedBy = '', addedByName = '', pref = DEFAULT_PREF }) {
  return {
    id: 'p' + now.toString(36) + Math.random().toString(36).slice(2, 7),
    url,
    name,
    type,
    genre: '',
    pref,
    city: '',
    address: '',
    memo,
    text: '', // スクショや投稿文から読み取った文章（検索に使う）
    photo: '', // 一覧に出す小さな写真（data URL）
    photoCrop: null, // 写真のトリミング { cx, cy, z, a }（中心の位置・拡大・縦横比）
    status: 'want',
    pinned: false,
    eventDate: '',
    addedBy,
    addedByName,
    createdAt: now,
    updatedAt: now,
  };
}

export function displayName(place) {
  if (place.name) return place.name;
  return `（名前未入力）${sourceLabel(place.url || '')}`;
}

// 絞り込み。filters: { type, pref, genre, status, q, unorganized, pinned }。ピン留めは常に先頭。
export function filterPlaces(places, f = {}) {
  const q = (f.q || '').trim().toLowerCase();
  return places
    .filter(p => !f.type || p.type === f.type)
    .filter(p => !f.pref || p.pref === f.pref)
    .filter(p => !f.genre || p.genre === f.genre)
    .filter(p => !f.status || p.status === f.status)
    .filter(p => !f.unorganized || !isOrganized(p))
    .filter(p => !f.pinned || p.pinned)
    .filter(p => {
      if (!q) return true;
      return [p.name, p.pref, p.city, p.address, p.genre, p.memo, p.text, p.url].some(v => String(v || '').toLowerCase().includes(q));
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt);
}

// 絞り込み候補。実際に使われている地域だけを出す（件数付き、多い順）。
export function usedPrefectures(places) {
  const count = new Map();
  for (const p of places) if (p.pref) count.set(p.pref, (count.get(p.pref) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || PREFECTURES.indexOf(a[0]) - PREFECTURES.indexOf(b[0]));
}

export function recentValues(places, key, limit = 6) {
  const seen = [];
  for (const p of [...places].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const v = p[key];
    if (v && !seen.includes(v)) seen.push(v);
    if (seen.length >= limit) break;
  }
  return seen;
}

export function usedCities(places, pref) {
  const set = new Set();
  for (const p of places) if (p.city && (!pref || p.pref === pref)) set.add(p.city);
  return [...set];
}

export function eventState(place, today = new Date()) {
  if (place.type !== 'event' || !place.eventDate) return null;
  const d = new Date(place.eventDate + 'T23:59:59');
  if (Number.isNaN(d.getTime())) return null;
  return d < today ? 'past' : 'upcoming';
}

export function typeInfo(id) {
  return TYPES.find(t => t.id === id) || TYPES[0];
}

// 招待コード。リンク（?join=…）をそのまま貼られても、コードだけ貼られても受け取れる。
export function parseJoinCode(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  try {
    const joined = new URL(t).searchParams.get('join');
    if (joined) return joined.trim();
  } catch { /* URLでなければ、コードそのものとして扱う */ }
  return /^[A-Za-z0-9]{10,40}$/.test(t) ? t : '';
}
