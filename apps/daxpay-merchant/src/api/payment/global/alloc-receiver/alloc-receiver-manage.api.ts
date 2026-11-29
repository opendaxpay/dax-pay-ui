import type {
  AllocReceiverApiAdapter,
  AllocReceiverAppOptionContext,
  AllocReceiverAppOptions,
  AllocReceiverChannelOption,
  AllocReceiverProductConfig,
} from '@daxpay/ui-biz/components/alloc-receiver-manage';

import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

import { AlipayDirectAppApi } from '#/api/payment/alipay/alipay-direct-app.api';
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
import { ChannelMerchantApi } from '#/api/payment/global/channel-merchant/channel-merchant.api';
import { WxMchAppApi } from '#/api/payment/wx/mch-app.api';

/**
 * 分账接收方管理页适配器(商户端)
 *
 * 注入共享组件 AllocReceiverManage: 商户号由后端登录上下文强制, 前端不传;
 * 通道商户候选取当前登录商户名册, 应用下拉按产品模式分派各通道应用接口。
 */

/** 单产品接收方 API(与接收方 API 工厂返回值同构) */
type ReceiverApi =
  | typeof AlipayDirectAllocReceiverApi
  | typeof AlipayIsvAllocReceiverApi
  | typeof DouyinDirectAllocReceiverApi
  | typeof MockAllocReceiverApi
  | typeof WechatDirectAllocReceiverApi
  | typeof WechatIsvAllocReceiverApi;

/** 支付产品 → 接收方管理端点(商户端 7 产品, 含模拟通道直连/服务商) */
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
 * 商户端微信服务商不展示服务商应用选择(后端按产品默认绑定自动解析), 故 spAppRequired=false。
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
    spAppRequired: false,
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

/** 通道商户结果 → 接收方页下拉项(商户端登录态已限定商户, 不带归属商户号) */
function toReceiverChannelOption(item: ChannelMerchantResult): AllocReceiverChannelOption {
  return {
    channel: item.channel,
    channelMchNo: item.channelMchNo ?? '',
    channelMerchantName: item.channelMerchantName,
    label: item.channelMerchantName || item.channelMchNo || '-',
    product: item.product,
    value: item.channelMchNo ?? '',
  };
}

/**
 * 接收方管理可选的通道商户(当前登录商户下, 仅保留已接入接收方的产品)
 */
export async function loadAllocReceiverChannelMchOptions(): Promise<AllocReceiverChannelOption[]> {
  const res = await ChannelMerchantApi.findAll();
  const list = res.data ?? [];
  return list
    .filter((item) => !!item.product && RECEIVER_SUPPORTED_PRODUCTS.has(item.product))
    .map((item) => toReceiverChannelOption(item));
}

/**
 * 应用下拉(按产品模式分派各通道应用接口, 均由后端按登录商户强制过滤)
 *
 * 微信服务商: 服务商应用由后端按产品默认绑定自动解析, 商户端只加载子商户应用。
 */
async function loadAllocReceiverAppOptions(ctx: AllocReceiverAppOptionContext): Promise<AllocReceiverAppOptions> {
  const empty: AllocReceiverAppOptions = { appOptions: [], spAppOptions: [], subAppOptions: [] };
  switch (ctx.appMode) {
    case 'alipay': {
      const res = await AlipayDirectAppApi.listByChannelMchNo(ctx.channelMchNo);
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
      const res = await DyMchAppApi.listAll();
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
      const res = await WxMchAppApi.listAll();
      return {
        ...empty,
        subAppOptions: (res.data ?? [])
          .filter((app) => !!app.wxAppId)
          .map((app) => ({
            label: `${app.appName ?? app.wxAppId}（${app.wxAppId}）`,
            value: app.wxAppId!,
          })),
      };
    }
    case 'wechat-merchant': {
      const res = await WxMchAppApi.listAll();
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
 * 商户号由后端登录上下文强制, 前端不传 mchNo(传了也会被覆盖)。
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
  create: (product, data) => RECEIVER_API_BY_PRODUCT[product]!.create(data).then(() => undefined),
  bind: (product, id, data) => RECEIVER_API_BY_PRODUCT[product]!.bind(id, data).then(() => undefined),
  unbind: (product, id) => RECEIVER_API_BY_PRODUCT[product]!.unbind(id).then(() => undefined),
  remove: (product, id) => RECEIVER_API_BY_PRODUCT[product]!.delete(id).then(() => undefined),
  updateAlias: (product, id, alias) => RECEIVER_API_BY_PRODUCT[product]!.updateAlias(id, alias).then(() => undefined),
  loadChannelMchOptions: loadAllocReceiverChannelMchOptions,
  loadAppOptions: loadAllocReceiverAppOptions,
  scanGenerateUrl: (data) => AllocReceiverScanAuthApi.generateUrl(data).then((res) => res.data),
  scanQueryResult: (queryCode) => AllocReceiverScanAuthApi.queryResult(queryCode).then((res) => res.data),
};
