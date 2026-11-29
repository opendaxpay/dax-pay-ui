import type {
  AllocReceiverApiAdapter,
  AllocReceiverAppOptionContext,
  AllocReceiverAppOptions,
  AllocReceiverChannelOption,
  AllocReceiverProductConfig,
} from '@daxpay/ui-biz/components/alloc-receiver-manage';

import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

import { AlipayMchAppApi } from '#/api/payment/channel/alipay/mch-app.api';
import { DyMchAppApi } from '#/api/payment/douyin/mch-app.api';
import {
  AlipayDirectAllocReceiverApi,
  AlipayIsvAllocReceiverApi,
  AllocReceiverScanAuthApi,
  DouyinDirectAllocReceiverApi,
  MockAllocReceiverApi,
  WechatDirectAllocReceiverApi,
  WechatIsvAllocReceiverApi,
} from '#/api/payment/global/alloc-receiver/alloc-receiver.api';
import { ChannelMerchantGlobalApi } from '#/api/payment/global/channel-merchant-global/channel-merchant-global.api';
import { ChannelMerchantApi } from '#/api/payment/global/channel-merchant/channel-merchant.api';
import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
import { WxMchAppApi } from '#/api/payment/wx/mch-app.api';
import { WxPlatformAppApi } from '#/api/payment/wx/platform-app.api';

/**
 * 分账接收方管理页适配器(运营端)
 *
 * 注入共享组件 AllocReceiverManage: 接收方 CRUD 复用既有通道端点(按支付产品分派),
 * 通道商户候选取全局台账(可按商户收窄), 应用下拉按产品模式分派各通道应用接口。
 */

/** 单产品接收方 API(与接收方 API 工厂返回值同构) */
type ReceiverApi =
  | typeof AlipayDirectAllocReceiverApi
  | typeof AlipayIsvAllocReceiverApi
  | typeof DouyinDirectAllocReceiverApi
  | typeof MockAllocReceiverApi
  | typeof WechatDirectAllocReceiverApi
  | typeof WechatIsvAllocReceiverApi;

/** 支付产品 → 接收方管理端点(运营端 7 产品, 含模拟通道直连/服务商) */
const RECEIVER_API_BY_PRODUCT: Record<string, ReceiverApi> = {
  alipay: AlipayDirectAllocReceiverApi,
  alipay_isv: AlipayIsvAllocReceiverApi,
  douyin_pay: DouyinDirectAllocReceiverApi,
  mock_isv: MockAllocReceiverApi,
  mock_pay: MockAllocReceiverApi,
  wechat_isv: WechatIsvAllocReceiverApi,
  wechat_pay: WechatDirectAllocReceiverApi,
};

/**
 * 支付产品 → 接收方配置(单一事实源, 与通道商户工作台旧抽屉保持一致)
 *
 * 关系类型下拉不提供 service_provider(微信通道保留值, 后端映射为 custom+自定义名);
 * 服务商产品必须选择服务商应用作为调用凭据。
 */
const RECEIVER_PRODUCT_CONFIG: Record<string, AllocReceiverProductConfig> = {
  alipay: {
    appMode: 'alipay',
    hasRelation: false,
    receiverTypes: ['USER_ID', 'LOGIN_NAME'],
    spAppRequired: false,
    allocSupported: true,
  },
  alipay_isv: {
    appMode: 'none',
    hasRelation: false,
    receiverTypes: ['USER_ID', 'LOGIN_NAME'],
    spAppRequired: false,
    allocSupported: false,
  },
  douyin_pay: {
    appMode: 'douyin',
    hasRelation: true,
    receiverTypes: ['MERCHANT_ID', 'PERSONAL_OPENID'],
    spAppRequired: false,
    allocSupported: true,
  },
  // 模拟通道(直连/服务商共用): 零资料接入, 无应用维度、无分账关系语义, 类型只开商户编号与用户ID
  mock_isv: {
    appMode: 'none',
    hasRelation: false,
    receiverTypes: ['MERCHANT_ID', 'USER_ID'],
    spAppRequired: false,
    allocSupported: true,
  },
  mock_pay: {
    appMode: 'none',
    hasRelation: false,
    receiverTypes: ['MERCHANT_ID', 'USER_ID'],
    spAppRequired: false,
    allocSupported: true,
  },
  wechat_isv: {
    appMode: 'wechat-isv',
    hasRelation: true,
    receiverTypes: ['MERCHANT_ID', 'PERSONAL_OPENID', 'PERSONAL_SUB_OPENID'],
    spAppRequired: true,
    allocSupported: false,
  },
  wechat_pay: {
    appMode: 'wechat-merchant',
    hasRelation: true,
    receiverTypes: ['MERCHANT_ID', 'PERSONAL_OPENID'],
    spAppRequired: false,
    allocSupported: true,
  },
};

/** 已接入接收方的产品白名单(= 产品端点映射的键集) */
const RECEIVER_SUPPORTED_PRODUCTS = new Set(Object.keys(RECEIVER_API_BY_PRODUCT));

/** 通道商户结果 → 接收方页下拉项(带归属商户号, 创建/扫码参数由选项直接解析) */
function toReceiverChannelOption(item: ChannelMerchantResult): AllocReceiverChannelOption {
  return {
    channel: item.channel,
    channelMchNo: item.channelMchNo ?? '',
    channelMerchantName: item.channelMerchantName,
    label: item.channelMerchantName || item.channelMchNo || '-',
    mchNo: item.mchNo,
    product: item.product,
    value: item.channelMchNo ?? '',
  };
}

/**
 * 接收方管理可选的通道商户(仅保留已接入接收方的产品)
 *
 * 传商户号时按该商户下的通道商户收窄, 不传按全局台账取前 200 条(筛选下拉用)。
 */
export async function loadAllocReceiverChannelMchOptions(mchNo?: string): Promise<AllocReceiverChannelOption[]> {
  let list: ChannelMerchantResult[];
  if (mchNo) {
    const res = await ChannelMerchantApi.findAllByMchNo(mchNo);
    list = res.data ?? [];
  } else {
    const res = await ChannelMerchantGlobalApi.page({ current: 1, size: 200 });
    list = res.data?.records ?? [];
  }
  return list
    .filter((item) => !!item.product && RECEIVER_SUPPORTED_PRODUCTS.has(item.product))
    .map((item) => toReceiverChannelOption(item));
}

/**
 * 应用下拉(按产品模式分派各通道应用接口)
 *
 * 支付宝直连的应用引用为 alipay_direct_app 主键(提交值), 微信/抖音为原始 appId。
 */
async function loadAllocReceiverAppOptions(ctx: AllocReceiverAppOptionContext): Promise<AllocReceiverAppOptions> {
  const empty: AllocReceiverAppOptions = { appOptions: [], spAppOptions: [], subAppOptions: [] };
  switch (ctx.appMode) {
    case 'alipay': {
      const res = await AlipayMchAppApi.listByChannelMchNo(ctx.mchNo ?? '', ctx.channelMchNo);
      return {
        ...empty,
        appOptions: (res.data ?? [])
          .filter((app) => !!app.aliAppId)
          .map((app) => ({
            label: `${app.appName ?? app.aliAppId}（${app.aliAppId}）`,
            value: String(app.id),
          })),
      };
    }
    case 'douyin': {
      const res = await DyMchAppApi.listByMchNo(ctx.mchNo ?? '');
      return {
        ...empty,
        appOptions: (res.data ?? [])
          .filter((app) => !!app.douyinAppId)
          .map((app) => ({
            label: `${app.appName ?? app.douyinAppId}（${app.douyinAppId}）`,
            value: app.douyinAppId!,
          })),
      };
    }
    case 'wechat-isv': {
      // 平台档(sp 必选) + 商户档(sub 可选)
      const [platformRes, mchRes] = await Promise.all([
        WxPlatformAppApi.listAll(),
        WxMchAppApi.listByMchNo(ctx.mchNo ?? ''),
      ]);
      return {
        ...empty,
        spAppOptions: (platformRes.data ?? [])
          .filter((app) => !!app.wxAppId)
          .map((app) => ({
            label: `${app.appName ?? app.wxAppId}（${app.wxAppId}）`,
            value: app.wxAppId!,
          })),
        subAppOptions: (mchRes.data ?? [])
          .filter((app) => !!app.wxAppId)
          .map((app) => ({
            label: `${app.appName ?? app.wxAppId}（${app.wxAppId}）`,
            value: app.wxAppId!,
          })),
      };
    }
    case 'wechat-merchant': {
      const res = await WxMchAppApi.listByMchNo(ctx.mchNo ?? '');
      return {
        ...empty,
        appOptions: (res.data ?? [])
          .filter((app) => !!app.wxAppId)
          .map((app) => ({
            label: `${app.appName ?? app.wxAppId}（${app.wxAppId}）`,
            value: app.wxAppId!,
          })),
      };
    }
    default: {
      return empty;
    }
  }
}

/**
 * 分账接收方管理页适配器(注入共享组件 AllocReceiverManage)
 *
 * 运营端创建/扫码必须带归属商户号(后端校验通道商户归属), 组件已保证前置于创建,
 * 这里对可选类型做兜底(空串会在后端参数校验阶段报错, 不会静默串商户)。
 */
export const allocReceiverApiAdapter: AllocReceiverApiAdapter = {
  productConfig: RECEIVER_PRODUCT_CONFIG,
  page: (product, params) => {
    const api = RECEIVER_API_BY_PRODUCT[product];
    if (!api) {
      return Promise.resolve({ current: 1, records: [], size: 0, total: 0 });
    }
    return api.page(params).then((res) => res.data ?? { current: 1, records: [], size: 0, total: 0 });
  },
  create: (product, data) =>
    RECEIVER_API_BY_PRODUCT[product]!.create({ ...data, mchNo: data.mchNo ?? '' }).then(() => undefined),
  bind: (product, id, data) => RECEIVER_API_BY_PRODUCT[product]!.bind(id, data).then(() => undefined),
  unbind: (product, id) => RECEIVER_API_BY_PRODUCT[product]!.unbind(id).then(() => undefined),
  remove: (product, id) => RECEIVER_API_BY_PRODUCT[product]!.delete(id).then(() => undefined),
  updateAlias: (product, id, alias) => RECEIVER_API_BY_PRODUCT[product]!.updateAlias(id, alias).then(() => undefined),
  loadChannelMchOptions: loadAllocReceiverChannelMchOptions,
  loadAppOptions: loadAllocReceiverAppOptions,
  scanGenerateUrl: (data) =>
    AllocReceiverScanAuthApi.generateUrl({ ...data, mchNo: data.mchNo ?? '' }).then((res) => res.data),
  scanQueryResult: (queryCode) => AllocReceiverScanAuthApi.queryResult(queryCode).then((res) => res.data),
  merchantLoader: merchantOptionLoader,
};
