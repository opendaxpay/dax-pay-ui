import type {
  AllocReceiverOptionItem,
  AllocReceiverOptionQuery,
} from '@daxpay/ui-biz/components/alloc-receiver-select';

import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 支付产品 → 接收方下拉端点前缀(单一事实源, 与各产品接收方管理端点同前缀)
 *
 * 四个通道(微信/支付宝/抖音/模拟)的直连与服务商档案分表维护, 按交易产品精确分派;
 * 模拟通道直连/服务商共用一套端点。
 */
const ALLOC_RECEIVER_OPTION_PREFIX: Record<string, string> = {
  alipay: '/admin/alipay/direct-alloc-receiver',
  alipay_isv: '/admin/alipay/isv-alloc-receiver',
  douyin_pay: '/admin/douyin/direct-alloc-receiver',
  mock_isv: '/admin/mock/alloc-receiver',
  mock_pay: '/admin/mock/alloc-receiver',
  wechat_isv: '/admin/wechat/isv-alloc-receiver',
  wechat_pay: '/admin/wechat/direct-alloc-receiver',
};

/**
 * 已报备接收方下拉选项
 *
 * 按支付产品分派到对应通道的 options 端点, 参数带商户号与通道商户号;
 * 产品未匹配时不发请求, 直接返回空列表(调用方已对非分账产品做拦截提示)。
 */
export function loadAllocReceiverOptions(
  query: AllocReceiverOptionQuery,
): Promise<{ records: AllocReceiverOptionItem[]; total?: number }> {
  const prefix = query.product ? ALLOC_RECEIVER_OPTION_PREFIX[query.product] : undefined;
  if (!prefix) {
    return Promise.resolve({ records: [], total: 0 });
  }
  // product 仅用于前端分派端点, 不透传给后端; 后端 options 端点不分页, 返回命中集合
  const params = {
    channelMchNo: query.channelMchNo,
    keyword: query.keyword,
    mchNo: query.mchNo,
  };
  return defHttp.get<Result<AllocReceiverOptionItem[]>>({ url: `${prefix}/options`, params }).then((res) => {
    const records = res.data ?? [];
    return { records, total: records.length };
  });
}
