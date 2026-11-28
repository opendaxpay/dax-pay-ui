import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

/** 卡片配置完整性角标数据(对齐 CredentialStatusTag 的 configured/missingFields 入参) */
export type ChannelConfigBadge = {
  /** 是否已配置(true 时角标组件自身不渲染) */
  configured: boolean;
  /** 本卡缺失的字段码(已按卡片字段集过滤) */
  missing: string[];
};

/**
 * 单卡角标: 行级 missingFields 与卡片字段集求交集
 * 产品未实现检查器(configured 为 null/undefined)时不渲染; 行级未配置但本卡字段无缺失时该卡不承担角标
 */
export function channelConfigBadge(merchant: ChannelMerchantResult, fields?: string[]): ChannelConfigBadge | undefined {
  const { configured } = merchant;
  if (configured === null || configured === undefined) {
    return undefined;
  }
  const missing = merchant.missingFields ?? [];
  const hit = fields?.length ? missing.filter((f) => fields.includes(f)) : missing;
  if (!configured && hit.length === 0) {
    return undefined;
  }
  return { configured, missing: hit };
}

/**
 * 按卡片 key 批量出角标数据(供 WorkbenchTileGrid 的 #badge 插槽使用)
 * 无 checkFields 的卡片不参与角标, 语义与原页面内联判断一致
 */
export function channelConfigBadgeMap(
  merchant: ChannelMerchantResult,
  groups: { cards: { checkFields?: string[]; key: string }[] }[],
): Record<string, ChannelConfigBadge | undefined> {
  const map: Record<string, ChannelConfigBadge | undefined> = {};
  groups.forEach((group) => {
    group.cards.forEach((card) => {
      if (!card.checkFields?.length) {
        return;
      }
      const badge = channelConfigBadge(merchant, card.checkFields);
      if (badge) {
        map[card.key] = badge;
      }
    });
  });
  return map;
}
