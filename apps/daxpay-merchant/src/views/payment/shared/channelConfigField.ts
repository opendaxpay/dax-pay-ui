import { $t } from '@vben/locales';

/**
 * 通道商户缺失字段码列表 → 已翻译文案列表
 *
 * null/undefined(该产品未实现配置检查)与空数组统一归为 undefined,
 * 供状态标签走「不渲染」第三态; 词条 payment.common.channelConfigField.<code>。
 * 运营端存在同构副本(apps/daxpay-admin/src/views/payment/shared/channelConfigField.ts), 改动需两端同步。
 */
export function translateFields(fields?: null | string[]): string[] | undefined {
  if (!fields || fields.length === 0) {
    return undefined;
  }
  return fields.map((code) => $t(`payment.common.channelConfigField.${code}`));
}
