import type { DescItem } from './types';

import { $t } from '@vben/locales';
import { formatDateTime } from '@vben/utils';

import {
  ALLOC_PROGRESS_TAG_COLOR,
  BIZ_STATUS_TAG_COLOR,
  FUND_STATUS_TAG_COLOR,
  REFUND_STATUS_TAG_COLOR,
} from '@daxpay/ui-biz/enums/payment';
import { formatYuan, toNumber } from '@daxpay/ui-biz/utils/pay-amount';

/**
 * 支付 / 退款详情页共用的状态字典与展示辅助
 *
 * 状态码值与颜色直接复用列表页(ui-biz enums)的既有映射, 避免同一状态在不同页面文案/颜色漂移;
 * 状态文案复用 payment.order.* 既有词条, 详情页只补本页独有的分组/空态/列名词条。
 */

/** 业务状态(普通/网关订单)颜色 */
export const bizStatusColorMap: Record<string, string> = BIZ_STATUS_TAG_COLOR;

/** 资金状态颜色 */
export const fundStatusColorMap: Record<string, string> = FUND_STATUS_TAG_COLOR;

/** 退款状态颜色 */
export const refundStatusColorMap: Record<string, string> = REFUND_STATUS_TAG_COLOR;

/** 交易分账进度颜色(待分账/不支持分账/分账中/已分账) */
export const allocStatusColorMap: Record<string, string> = ALLOC_PROGRESS_TAG_COLOR;

/** 通道回调处理结果颜色(与回调记录列表一致, 颜色为 antd 预设色, 不进 i18n) */
export const callbackStatusColorMap: Record<string, string> = {
  success: 'green',
  fail: 'red',
  close: 'default',
  ignore: 'default',
  exception: 'red',
  not_found: 'orange',
};

/**
 * 字典词条取值(缺失回退原编码)
 */
export function dictLabel(prefix: string, code?: null | string): string {
  if (!code) {
    return '-';
  }
  const key = `${prefix}.${code}`;
  const text = $t(key);
  return text && text !== key ? text : code;
}

/** 业务状态文案 */
export function bizStatusText(code?: null | string): string {
  return dictLabel('payment.order.bizStatus', code);
}

/** 资金状态文案 */
export function fundStatusText(code?: null | string): string {
  return dictLabel('payment.order.fundStatus', code);
}

/** 退款状态文案 */
export function refundStatusText(code?: null | string): string {
  return dictLabel('payment.order.refund.status', code);
}

/** 交易分账进度文案 */
export function allocStatusText(code?: null | string): string {
  return dictLabel('payment.order.allocStatus', code);
}

/** 交易形态文案(普通支付/网关支付) */
export function tradeTypeText(code?: null | string): string {
  return dictLabel('payment.order.tradeType', code);
}

/** 网关类型文案 */
export function gatewayTypeText(code?: null | string): string {
  return dictLabel('payment.order.gatewayType', code);
}

/** 订单来源文案(未知来源原样展示) */
export function sourceText(code?: null | string): string {
  return dictLabel('payment.order.detail.dict.source', code);
}

/** 商户通知事件文案(未知事件原样展示) */
export function noticeEventText(code?: null | string): string {
  return dictLabel('payment.order.detail.dict.noticeEvent', code);
}

/** 异常订单类型文案 */
export function abnormalTypeText(code?: null | string): string {
  return dictLabel('payment.order.detail.dict.abnormalType', code);
}

/** 回调处理结果文案(复用 dict.callback_status) */
export function callbackStatusText(code?: null | string): string {
  return dictLabel('dict.callback_status', code);
}

/** 回调类型词条后缀(pay/refund/alloc/transfer) */
const CALLBACK_TYPE_KEYS: Record<string, string> = {
  alloc: 'typeAlloc',
  pay: 'typePay',
  refund: 'typeRefund',
  transfer: 'typeTransfer',
};

/**
 * 通道回调类型文案(复用通道回调记录列表词条)
 */
export function callbackTypeText(code?: null | string): string {
  if (!code) {
    return '-';
  }
  const suffix = CALLBACK_TYPE_KEYS[code];
  return suffix ? $t(`payment.record.callbackRecord.${suffix}`) : code;
}

/** 资金流水类型词条后缀(pay/refund) */
const FLOW_TYPE_KEYS: Record<string, string> = {
  pay: 'typePay',
  refund: 'typeRefund',
};

/**
 * 资金流水类型文案(复用资金流水列表词条)
 */
export function flowTypeText(code?: null | string): string {
  if (!code) {
    return '-';
  }
  const suffix = FLOW_TYPE_KEYS[code];
  return suffix ? $t(`payment.record.fundFlow.${suffix}`) : code;
}

/**
 * 支付能力文案(复用收银台能力字典; 缺失回退原编码)
 */
export function capabilityText(code?: null | string): string {
  if (!code) {
    return '-';
  }
  const key = `payment.merchant.cashier.cashier.capabilities.${code}`;
  const text = $t(key);
  return text && text !== key ? text : code;
}

/**
 * 金额分 → 元展示(千分位, 固定 2 位小数, 带 ¥ 前缀); 缺失返回「-」
 */
export function formatMoney(fen?: null | number | string): string {
  const value = toNumber(fen);
  if (value === undefined) {
    return '-';
  }
  return `¥${formatYuan(value / 100)}`;
}

/**
 * 金额分 → 元展示(带负号, 用于退款金额); 缺失返回「-」
 */
export function formatNegativeMoney(fen?: null | number | string): string {
  const value = toNumber(fen);
  if (value === undefined) {
    return '-';
  }
  return `-¥${formatYuan(value / 100)}`;
}

/**
 * 金额归一(分)
 *
 * 后端 Long 序列化为字符串, 求和/比较前统一转数字, 避免字符串拼接与字典序比较。
 */
export function toAmount(value?: null | number | string): number | undefined {
  return toNumber(value);
}

/**
 * 时间展示(yyyy-MM-dd HH:mm:ss, 后端东八区墙钟); 缺失返回「-」
 */
export function formatTime(value?: null | string): string {
  return formatDateTime(value) || '-';
}

/**
 * 报文展示(JSON 美化缩进; 非 JSON 文本原样返回; 空值返回空串, 空态文案由调用方给)
 */
export function formatPayloadText(content?: null | string): string {
  if (!content) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(content), null, 2);
  } catch {
    return content;
  }
}

/**
 * 渠道/产品/方式等编码字段的展示名(缺失回退「-」)
 */
export function lookupLabel(map: Record<string, string>, code?: null | string): string {
  if (!code) return '-';
  return map[code] ?? code;
}

/**
 * 展示值是否为空(null / undefined / 空白串, 以及格式化与字典函数缺失时返回的「-」占位)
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
