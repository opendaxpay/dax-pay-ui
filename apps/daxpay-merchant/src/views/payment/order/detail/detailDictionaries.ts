import { $t } from '@vben/locales';
import { formatDateTime } from '@vben/utils';

import { channelI18nMap } from '@daxpay/ui-biz/enums/payment/channelEnum';
import { productI18nMap } from '@daxpay/ui-biz/enums/payment/productEnum';
import { providerI18nMap } from '@daxpay/ui-biz/enums/payment/providerEnum';
import { toNumber } from '@daxpay/ui-biz/utils/pay-amount';
/**
 * 支付/退款详情页码值文案与金额工具
 *
 * 码值文案统一走 i18n 词条: 业务状态/资金状态/退款状态/分账状态复用
 * `payment.order.*` 既有词条, 通道/产品/渠道复用 ui-biz 枚举内的 i18n key 映射,
 * 支付方式复用 dict.pay_method 字典; 未知码值原样展示, 不在前端硬编码中文。
 */

/** 状态圆点颜色 → Tailwind 背景类(静态字面量, 供 Tailwind 扫描生成) */
const STATUS_DOT_CLASS_MAP: Record<string, string> = {
  blue: 'bg-blue-500',
  cyan: 'bg-blue-500',
  green: 'bg-green-500',
  orange: 'bg-orange-500',
  processing: 'bg-blue-500',
  red: 'bg-red-500',
};

/** 头部状态圆点默认颜色(未知/默认标签色) */
const DEFAULT_STATUS_DOT_CLASS = 'bg-gray-400';

/**
 * 取 i18n 词条文本, 缺词条时回退原码值
 *
 * @param key i18n key
 * @param fallback 词条缺失时的回退文本
 */
function translateOr(key: string, fallback: string): string {
  const text = $t(key);
  return text && text !== key ? text : fallback;
}

/**
 * 状态文案(空码值返回 undefined, 供「空值行不渲染」的行使用; 未知码值原样展示)
 *
 * @param prefix 状态词条前缀(如 `payment.order.bizStatus.`)
 * @param code 状态码
 */
export function statusText(prefix: string, code?: null | string): string | undefined {
  if (!code) {
    return undefined;
  }
  return translateOr(`${prefix}${code}`, code);
}

/** 状态文案(空码值展示 '-') */
export function statusLabel(prefix: string, code?: null | string): string {
  return statusText(prefix, code) ?? '-';
}

/**
 * i18n 映射表取展示名(i18n key 映射 → 词条 → 回退原码值)
 *
 * @param map 码值 → i18n key 映射
 * @param code 码值
 */
export function i18nCodeName(map: Record<string, string>, code?: null | string): string | undefined {
  if (!code) {
    return undefined;
  }
  const key = map[code];
  return key ? translateOr(key, code) : code;
}

/** 支付通道展示名 */
export function channelText(code?: null | string): string | undefined {
  return i18nCodeName(channelI18nMap, code);
}

/** 支付产品展示名 */
export function productText(code?: null | string): string | undefined {
  return i18nCodeName(productI18nMap, code);
}

/** 支付渠道展示名(付款钱包维度) */
export function providerText(code?: null | string): string | undefined {
  return i18nCodeName(providerI18nMap, code);
}

/** 支付方式展示名(复用 dict.pay_method 字典) */
export function methodText(code?: null | string): string | undefined {
  if (!code) {
    return undefined;
  }
  return translateOr(`dict.pay_method.${code}`, code);
}

/** 支付能力展示名(复用收银台能力字典) */
export function capabilityText(code?: null | string): string | undefined {
  if (!code) {
    return undefined;
  }
  return translateOr(`payment.merchant.cashier.cashier.capabilities.${code}`, code);
}

/** 状态标签颜色(未知码值用中性 default, 不把原始码值当颜色传给 a-tag) */
export function statusTagColor(colorMap: Record<string, string>, code?: null | string): string {
  return (code ? colorMap[code] : undefined) ?? 'default';
}

/** 状态圆点颜色类(按状态标签颜色取, 未映射的用灰色) */
export function statusDotClassOf(color: string): string {
  return STATUS_DOT_CLASS_MAP[color] ?? DEFAULT_STATUS_DOT_CLASS;
}

/**
 * 金额分转元文本(千分位 + 两位小数), 空值返回 undefined
 *
 * 后端 Long 序列化为字符串, 入参兼容字符串并统一转数字; 0 正常显示为 0.00, 与空值区分。
 */
export function amountText(amount?: null | number | string): string | undefined {
  const n = toNumber(amount);
  if (n === undefined) {
    return undefined;
  }
  return (n / 100).toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

/** 金额分转元文本(带 ¥ 前缀), 空值返回 undefined */
export function moneyText(amount?: null | number | string): string | undefined {
  const text = amountText(amount);
  return text === undefined ? undefined : `¥${text}`;
}

/** 金额归一(分), 求和/比较前统一转数字 */
export function toAmount(value?: null | number | string): number | undefined {
  return toNumber(value) ?? undefined;
}

/** 时间格式化文本(yyyy-MM-dd HH:mm:ss), 空值返回 undefined */
export function dateTimeText(time?: null | string): string | undefined {
  return formatDateTime(time) || undefined;
}

/** 汇总集合中指定金额字段(单位分, 入参兼容字符串) */
export function sumAmount<T>(list: T[] | undefined, pick: (row: T) => null | number | string | undefined): number {
  return (list ?? []).reduce((sum, row) => sum + (toNumber(pick(row)) ?? 0), 0);
}

/** 取集合中时间最近的一条(时间取不到的排在最后) */
export function latestByTime<T>(list: T[] | undefined, pickTime: (row: T) => null | string | undefined): T | undefined {
  return [...(list ?? [])].toSorted((a, b) => (pickTime(b) ?? '').localeCompare(pickTime(a) ?? ''))[0];
}

/** 格式化通道报文(JSON 美化, 非 JSON 原样返回) */
export function formatJsonBody(body?: string): string {
  if (!body) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
