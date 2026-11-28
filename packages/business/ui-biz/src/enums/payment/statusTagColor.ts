/**
 * 业务状态标签颜色映射(antd 预设色)
 *
 * 颜色不是文案, 必须固定为英文预设色, 禁止放进 i18n 词条:
 * 多语言流程会把 orange/green/default 当作普通单词翻译(如 オレンジ/緑/주황색/기본),
 * `<a-tag :color>` 拿到非预设值会走自定义色分支(浅底 + 非法字色), 暗色下标签文字不可见。
 */
export const BIZ_STATUS_TAG_COLOR: Record<string, string> = {
  /** 待支付 */
  wait_pay: 'orange',
  /** 支付中 */
  paying: 'processing',
  /** 已支付 */
  paid: 'green',
  /** 支付失败 */
  failed: 'red',
  /** 已关闭 */
  closed: 'default',
  /** 已过期 */
  expired: 'red',
};

/** 资金交易状态标签颜色 */
export const FUND_STATUS_TAG_COLOR: Record<string, string> = {
  /** 初始化 */
  init: 'default',
  /** 处理中 */
  processing: 'processing',
  /** 成功 */
  success: 'green',
  /** 失败 */
  fail: 'red',
  /** 已关闭 */
  close: 'default',
  /** 已取消 */
  cancel: 'default',
};

/** 退款状态标签颜色 */
export const REFUND_STATUS_TAG_COLOR: Record<string, string> = {
  /** 退款中 */
  progress: 'processing',
  /** 退款成功 */
  success: 'green',
  /** 退款失败 */
  fail: 'red',
  /** 已关闭 */
  close: 'default',
};

/** 分账状态标签颜色 */
export const ALLOC_STATUS_TAG_COLOR: Record<string, string> = {
  /** 分账中 */
  processing: 'processing',
  /** 分账成功 */
  success: 'green',
  /** 部分成功 */
  partial: 'orange',
  /** 分账失败 */
  fail: 'red',
};

/**
 * 资金交易列表上的分账进度标签颜色
 *
 * 注意: 与分账订单自身的执行状态(ALLOC_STATUS_TAG_COLOR)不是同一套状态码
 */
export const ALLOC_PROGRESS_TAG_COLOR: Record<string, string> = {
  /** 待分账 */
  none: 'blue',
  /** 不支持分账 */
  unsupported: 'warning',
  /** 分账中 */
  processing: 'processing',
  /** 已分账未完结 */
  allocated: 'orange',
  /** 已分账已完结 */
  finished: 'green',
  /** 已分账 */
  done: 'green',
};

/** 转账状态标签颜色 */
export const TRANSFER_STATUS_TAG_COLOR: Record<string, string> = {
  /** 转账中 */
  processing: 'processing',
  /** 成功 */
  success: 'green',
  /** 失败 */
  fail: 'red',
  /** 已关闭 */
  close: 'default',
};

/** 易支付订单/退款状态标签颜色(状态码为 0/1 字符串) */
export const EASYPAY_STATUS_TAG_COLOR: Record<string, string> = {
  /** 待支付 / 处理中 */
  '0': 'orange',
  /** 已支付 / 退款成功 */
  '1': 'green',
  /** 已支付(字符串状态) */
  success: 'green',
  /** 待支付(字符串状态) */
  pending: 'orange',
  /** 处理中(字符串状态) */
  progress: 'orange',
};

/**
 * 状态码 → 标签颜色
 *
 * 未知状态统一兜底为 antd 中性态 `default`, 绝不把原始状态码/词条 key 直接当颜色传给 a-tag,
 * 否则会触发自定义色分支导致暗色下不可见。
 * @param colorMap 状态颜色映射
 * @param status 状态码
 */
export function resolveTagColor(
  colorMap: Record<string, string>,
  status?: null | number | string,
): string {
  if (status === undefined || status === null || status === '') {
    return 'default';
  }
  return colorMap[String(status)] ?? 'default';
}
