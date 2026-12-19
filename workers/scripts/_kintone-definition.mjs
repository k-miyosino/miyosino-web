/**
 * kintone のアプリの定義（workers/kintone/*.json）を、kintone に送る形にする計算と、今のフィールドとの比べ方。
 * kintone に頼らないので、テストしやすいように分けている（workers/test/kintone-definition-tools.test.ts）
 */

/**
 * 定義の properties を、kintone に送る形にする。
 * - 「_」で始まるキー（説明や「_既存」の印）は外す（kintone は知らないキーを受け付けない）
 * - ルックアップの関連アプリ（relatedApp.app）が空のものに、参照先のアプリ ID を入れる（開発用と本番でアプリ ID が違うため、定義には書かない）。
 *   lookupApps が文字列ならすべてのルックアップに、{ フィールドコード: アプリ ID } ならそのフィールドに入れる
 *
 * @param {Record<string, any>} properties
 * @param {string | Record<string, string> | undefined} lookupApps
 */
export function toKintoneProperties(properties, lookupApps) {
  const strip = (value) => {
    if (Array.isArray(value)) return value.map(strip);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => !key.startsWith('_'))
          .map(([key, inner]) => [key, strip(inner)])
      );
    }
    return value;
  };
  const result = strip(properties);
  for (const [code, field] of Object.entries(result)) {
    if (field.lookup && !field.lookup.relatedApp?.app) {
      const app = typeof lookupApps === 'string' ? lookupApps : lookupApps?.[code];
      if (!app) {
        throw new Error(
          `「${field.label}」（${code}）はルックアップです。--lookup-app（ルックアップが 1 つのとき）か --lookup-apps ${code}=<アプリ ID> で参照するアプリの ID を指定してください`
        );
      }
      field.lookup.relatedApp = { app };
    }
  }
  return result;
}

/**
 * --lookup-apps の値（「parking=118,property=40」）を { フィールドコード: アプリ ID } にする。
 * アプリ ID は数字だけを受け付ける（kintone に送る JSON に入れるため）
 *
 * @param {string | undefined} value
 * @returns {Record<string, string> | undefined}
 */
export function parseLookupApps(value) {
  if (value === undefined) return undefined;
  const result = {};
  for (const pair of value.split(',')) {
    const match = /^([a-z_][a-z0-9_]*)=(\d{1,10})$/.exec(pair.trim());
    if (!match) throw new Error('--lookup-apps は「parking=118,property=40」の形で指定してください');
    result[match[1]] = String(Number(match[2]));
  }
  return result;
}

/**
 * 今のアプリのフィールドと定義を比べて、足すもの・消すものを決める。
 * - 定義にあって今ないフィールドは足す。ただし「_既存」の印のあるフィールドは、前からあるはずなので足さずに止める
 *   （フィールドコードが違うまま足すと、同じ名前のフィールドが 2 つできてしまうため。同じ名前のものがあれば、そのコードを知らせる）
 * - 今あって定義の remove（名前と種類）に当てはまるフィールドは消す
 * - 同じコードで種類が違えば止める。ただし「_置き換える」の印のあるフィールドは、消して作り直す（kintone はフィールドの種類を変えられないため。
 *   入っている値はなくなる）。作り直すフィールドは replace に入れ、remove と add の両方にも入れる
 * - それ以外の、定義にない今のフィールドは残して知らせる（kintone が自動で持つレコード番号などは数えない）
 * - 残すフィールドの自動計算の式が、消すフィールドを使っていれば、その自動計算をやめる（式があるとフィールドを消せないため）
 *
 * @param {Record<string, { type: string; code: string; label: string; expression?: string }>} current 今のフィールド（/k/v1/preview/app/form/fields.json の properties）
 * @param {{ properties: Record<string, any>; remove?: { label: string; type: string }[] }} definition
 * @returns {{ add: string[]; remove: string[]; replace: string[]; clearExpression: string[]; extra: string[]; errors: string[] }}
 */
export function planFieldChanges(current, definition) {
  const currentFields = Object.values(current ?? {}).filter((field) => !SYSTEM_TYPES.has(field.type));
  const { add, replace, errors } = checkDefinedFields(current ?? {}, currentFields, definition.properties);
  const classified = classifyCurrentFields(currentFields, definition);
  const remove = [...classified.remove, ...replace];
  const { extra } = classified;

  // 自動計算の式は、ほかのフィールドをフィールドコードで書く。消すフィールドのコードが式に出てくれば、その式をやめる
  const clearExpression = currentFields
    .filter((field) => !remove.includes(field.code) && field.expression)
    .filter((field) => remove.some((code) => field.expression.includes(code)))
    .map((field) => field.code);
  return { add: [...add, ...replace], remove, replace, clearExpression, extra, errors };
}

/** 定義のフィールドごとに、今あるか・種類が同じかを確かめ、足すもの・作り直すものと止める理由を集める */
function checkDefinedFields(current, currentFields, properties) {
  const add = [];
  const replace = [];
  const errors = [];
  for (const [code, field] of Object.entries(properties)) {
    const now = current[code];
    if (now) {
      if (now.type === field.type) continue;
      if (field._置き換える) replace.push(code);
      else errors.push(`「${now.label}」（${code}）の種類が ${now.type} です（定義は ${field.type}）`);
    } else if (field._既存) {
      errors.push(missingExistingField(currentFields, code, field));
    } else {
      add.push(code);
    }
  }
  return { add, replace, errors };
}

/** 前からあるはずのフィールドがないときの知らせ（同じ名前のものがあれば、そのコードを知らせる） */
function missingExistingField(currentFields, code, field) {
  const sameLabel = currentFields.find((other) => other.label === field.label);
  return sameLabel
    ? `「${field.label}」のフィールドコードが ${sameLabel.code} です（定義は ${code}）。kintone の画面でコードを ${code} に直すか、定義を直してください`
    : `前からあるはずの「${field.label}」（${code}）がありません。直すアプリの ID か確かめてください`;
}

/** 定義にない今のフィールドを、消すもの（定義の remove に当てはまる）と残すものに分ける */
function classifyCurrentFields(currentFields, definition) {
  const remove = [];
  const extra = [];
  for (const field of currentFields) {
    if (definition.properties[field.code]) continue;
    const removable = (definition.remove ?? []).some((r) => r.label === field.label && r.type === field.type);
    (removable ? remove : extra).push(field.code);
  }
  return { remove, extra };
}

/** kintone がどのアプリにも自動で持たせるフィールド（比べない） */
const SYSTEM_TYPES = new Set([
  'RECORD_NUMBER',
  '__ID__',
  '__REVISION__',
  'CREATOR',
  'CREATED_TIME',
  'MODIFIER',
  'UPDATED_TIME',
  'STATUS',
  'STATUS_ASSIGNEE',
  'CATEGORY',
]);
