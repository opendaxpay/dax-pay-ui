import { computed } from 'vue';

import { usePreferences } from '@vben/preferences';

/**
 * 操作列宽度语言补偿(px)
 *
 * 操作列是固定宽度的文字按钮组, 中文以外的语言文案明显更长
 * (如 同步状态 → 日语「同期ステータス」、泰语/越南语更长),
 * 直接沿用中文列宽会把第 2/3 个按钮裁掉, 这里按当前语言追加宽度。
 */
const LOCALE_EXTRA_WIDTH: Record<string, number> = {
  'en-US': 32,
  'id-ID': 40,
  'ja-JP': 64,
  'ko-KR': 40,
  'ms-MY': 40,
  'th-TH': 72,
  'vi-VN': 48,
};

/**
 * 操作列宽度(按当前界面语言自动加宽)
 *
 * 用法: `<vxe-column :width="actionColumnWidth" fixed="right">`
 * 其中 `const actionColumnWidth = useActionColumnWidth(200)`
 * @param base 中文界面下的基准宽度(px), 与既有列宽保持一致
 */
export function useActionColumnWidth(base = 200) {
  const { locale } = usePreferences();
  return computed(() => base + (LOCALE_EXTRA_WIDTH[locale.value] ?? 0));
}
