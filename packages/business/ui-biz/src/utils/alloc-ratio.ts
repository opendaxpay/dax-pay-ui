/**
 * 分账比例工具(万分比 ↔ 百分比)
 *
 * 后端分账组成员比例以万分比整数存储(10000 = 100%), 前端按百分比录入与展示,
 * 最多 2 位小数(0.01% = 1 万分比), 换算只在提交/回显两个边界做一次。
 */

/** 万分比总量(10000 = 100%) */
export const ALLOC_RATIO_TOTAL = 10_000;

/** 将后端 ratio 安全转为有限数字; 无效时返回 undefined */
function toRatioNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * 万分比 → 百分比(1234 -> 12.34), 收敛 2 位小数
 *
 * 无效输入返回 undefined(a-input-number 空值占位)。
 */
export function ratioToPercent(ratio?: unknown): number | undefined {
  const n = toRatioNumber(ratio);
  if (n === undefined) {
    return undefined;
  }
  return Number((n / 100).toFixed(2));
}

/**
 * 百分比 → 万分比(12.34 -> 1234), 四舍五入到整数万分比
 *
 * 无效输入返回 undefined。
 */
export function percentToRatio(percent?: unknown): number | undefined {
  const n = toRatioNumber(percent);
  if (n === undefined) {
    return undefined;
  }
  return Math.round(n * 100);
}

/**
 * 万分比展示为百分比字符串(1234 -> "12.34%"); 无效输入返回 '-'
 */
export function formatRatioPercent(ratio?: unknown): string {
  const n = ratioToPercent(ratio);
  if (n === undefined) {
    return '-';
  }
  return `${n}%`;
}

/**
 * 按比例估算分账金额(分): floor(订单金额 × ratio / 10000)
 *
 * 尾差(除以 10000 后的余数)留存商户, 不在成员间二次分配。
 */
export function calcAllocAmount(orderAmount: number, ratio?: unknown): number {
  const n = toRatioNumber(ratio);
  const amount = toRatioNumber(orderAmount) ?? 0;
  if (n === undefined || n <= 0) {
    return 0;
  }
  return Math.floor((amount * n) / ALLOC_RATIO_TOTAL);
}
