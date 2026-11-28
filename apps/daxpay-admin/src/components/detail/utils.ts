import type { DescItem } from './types';

/**
 * 空值判断(空串/纯空白/占位符 '-' 视为无值, 详情里不渲染该行)
 */
export function isBlankValue(value?: null | string): boolean {
  return value === null || value === undefined || value.trim() === '' || value === '-';
}

/**
 * 字段项里是否有有值项(空值项不渲染, 全为空时调用方据此隐藏整个分组)
 */
export function hasVisibleItem(items: DescItem[]): boolean {
  return items.some((item) => !isBlankValue(item.value));
}
