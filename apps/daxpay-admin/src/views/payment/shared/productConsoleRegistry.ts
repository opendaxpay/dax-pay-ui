import type { Component } from 'vue';

import { defineAsyncComponent } from 'vue';

import { ProductEnum } from '#/enums/payment';

/// # 支付产品前端能力注册表
///
/// 单一事实源: 「产品 → 平台级配置形态 / 产品工作台组件 / 通道商户建档组件 / 通道商户工作台组件」
/// 的三个消费方(产品配置分发页、通道商户建档分发页、通道商户详情分发页)统一从此表取,
/// 新增通道只需在此增删一行, 不再分别维护三份硬编码映射。
///
/// 未登记的产品由 [#getProductConsole] 回退为 `platformConfig = none` 的通用落地页
/// (产品概览 + 通道商户入口 + 商户侧参数指引), 因此不会出现"进入即空态"的死胡同。

/// 平台级配置形态
/// - isvKey: 平台级密钥/证书(按 product 维度全局一份)
/// - wxApp: 仅需平台默认微信应用能力绑定(平台应用 + 能力)
/// - none: 无平台级配置, 通道参数全部在通道商户中维护
export type PlatformConfigKind = 'isvKey' | 'none' | 'wxApp';

/// 商户侧参数分组编码(通用落地页参数指引使用, 文案见 payment.constant.product.productConsole.param.*)
export type MerchantParamCode = 'appId' | 'callback' | 'cert' | 'mchIdentity' | 'signKey' | 'terminalNo';

export interface ProductConsoleEntry {
  /// 产品工作台组件; 缺省时渲染通用落地页
  console?: Component;
  /// 通道商户建档组件; 缺省表示该产品暂不支持在线建档
  createComponent?: Component;
  /// 商户侧需在通道商户中维护的参数分组
  merchantParamGroups?: MerchantParamCode[];
  /// 通道商户工作台组件; 缺省表示该产品暂无商户工作台
  manageComponent?: Component;
  /// 是否接入投诉(通道已注册投诉策略): 工作台据此显隐「同步投诉」磁贴
  complaint?: boolean;
  /// 平台级配置形态
  platformConfig: PlatformConfigKind;
}

/// 未登记产品的默认形态: 无平台级配置的通用落地页
const DEFAULT_ENTRY: ProductConsoleEntry = { platformConfig: 'none' };

/// 异步组件(按需分包, 与既有分发页语义一致)
function asyncPage(loader: () => Promise<any>): Component {
  return defineAsyncComponent(loader);
}

// ===== 多产品共用组件(对象必须是同一实例, 分发页按引用相等判断是否需要重新挂载) =====

/// 银联商务: 6 个产品共用同一建档组件
const UmsMchCreateConfig = asyncPage(() => import('#/views/payment/channel/ums/config/UmsMchCreateConfig.vue'));
/// 银联商务: 6 个产品共用同一商户工作台
const UmsDirectMchManage = asyncPage(() => import('#/views/payment/channel/ums/manage/UmsDirectMchManage.vue'));
/// 模拟通道: 直连/服务商共用同一建档组件
const MockMchCreateConfig = asyncPage(() => import('#/views/payment/channel/mock/config/MockMchCreateConfig.vue'));
/// 模拟通道: 直连/服务商共用同一商户工作台
const MockMchManage = asyncPage(() => import('#/views/payment/channel/mock/manage/MockMchManage.vue'));
/// 直连通道: 通用建档表单(schema 驱动, 首批覆盖 6 个通道)
const GenericDirectMchCreateConfig = asyncPage(
  () => import('#/views/payment/channel/common/GenericDirectMchCreateConfig.vue'),
);

/// 产品能力注册表(仅登记有差异的产品, 其余走默认形态)
export const productConsoleRegistry: Record<string, ProductConsoleEntry> = {
  // ===== 服务商/平台密钥型产品(平台级密钥 + 平台默认微信能力绑) =====
  [ProductEnum.WECHAT_ISV]: {
    console: asyncPage(() => import('#/views/payment/channel/wechat/manage/WechatIsvManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/wechat/config/WechatMchCreateConfig.vue')),
    manageComponent: asyncPage(
      () => import('#/views/payment/channel/wechat/manage/mch/WechatChannelMerchantManage.vue'),
    ),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    complaint: true,
    platformConfig: 'isvKey',
  },
  [ProductEnum.ALIPAY_ISV]: {
    console: asyncPage(() => import('#/views/payment/channel/alipay/manage/AlipayIsvManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/alipay/config/AlipayMchCreateConfig.vue')),
    manageComponent: asyncPage(
      () => import('#/views/payment/channel/alipay/manage/mch/AlipayChannelMerchantManage.vue'),
    ),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    complaint: true,
    platformConfig: 'isvKey',
  },
  [ProductEnum.DOUGONG_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/dougong/manage/DougongManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/dougong/config/DougongMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/dougong/manage/mch/DougongMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'appId'],
    platformConfig: 'isvKey',
  },
  // 汇付数字人民币: 与斗拱共用服务商密钥表与建档/商户工作台(create 接口按 product 区分)
  [ProductEnum.HUIFU_ECNY]: {
    console: asyncPage(() => import('#/views/payment/channel/dougong/manage/HuifuEcnyManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/dougong/config/DougongMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/dougong/manage/mch/DougongMchManage.vue')),
    merchantParamGroups: ['mchIdentity'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.FUYOU_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/fuyou/manage/FuyouManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/fuyou/config/FuyouMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/fuyou/manage/mch/FuyouMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  // 富友合作方: 与服务商共用 spay 凭证结构与产品级密钥表, 建档/商户工作台复用服务商实现
  [ProductEnum.FUYOU_PARTNER]: {
    console: asyncPage(() => import('#/views/payment/channel/fuyou/manage/FuyouPartnerManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/fuyou/config/FuyouMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/fuyou/manage/mch/FuyouMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.HKRT_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/hkrt/manage/HkrtManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/hkrt/config/HkrtMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/hkrt/manage/mch/HkrtMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.HM_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/hmpay/manage/HmpayManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/hmpay/config/HmpayMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/hmpay/manage/mch/HmpayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.LAKALA_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/lakala/manage/LakalaManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/lakala/config/LakalaMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/lakala/manage/mch/LakalaMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  // 拉卡拉MOSS: 与拉卡拉共用服务商密钥表与建档/商户工作台(create 接口按 product 区分)
  [ProductEnum.LAKALA_MOSS]: {
    console: asyncPage(() => import('#/views/payment/channel/lakala/manage/LakalaMossManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/lakala/config/LakalaMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/lakala/manage/mch/LakalaMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.LESHUA_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/leshua/manage/LeshuaManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/leshua/config/LeshuaMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/leshua/manage/mch/LeshuaMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.VBILL_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/vbill/manage/VbillManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/vbill/config/VbillMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/vbill/manage/mch/VbillMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'isvKey',
  },
  [ProductEnum.SHENG_ISV]: {
    console: asyncPage(() => import('#/views/payment/channel/sheng/manage/ShengIsvManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/sheng/config/ShengIsvMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/sheng/manage/mch/ShengIsvMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'appId'],
    platformConfig: 'isvKey',
  },

  // ===== 仅需平台默认微信应用能力绑定的产品(每通道一份工作台实现, 与通道专属工作台同构) =====
  [ProductEnum.ADA_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/adapay/manage/AdapayManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/adapay/config/AdapayMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/adapay/manage/AdapayDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.BAOFU_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/baofu/manage/BaofuManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/baofu/manage/mch/BaofuDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'cert'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.EPAY_LINKS]: {
    console: asyncPage(() => import('#/views/payment/channel/epaylinks/manage/EpayLinksManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(
      () => import('#/views/payment/channel/epaylinks/manage/mch/EpayLinksDirectMchManage.vue'),
    ),
    merchantParamGroups: ['mchIdentity', 'signKey', 'cert'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.FUYOU_DIRECT]: {
    console: asyncPage(() => import('#/views/payment/channel/fuyou/manage/FuyouDirectManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/fuyou/config/FuyouDirectMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/fuyou/manage/mch/FuyouDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.FUYOU_INTERNET]: {
    console: asyncPage(() => import('#/views/payment/channel/fuyou/manage/FuyouInternetManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/fuyou/manage/mch/FuyouInternetMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'cert'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.LLIAN_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/llianpay/manage/LlianManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/llianpay/manage/mch/LlianDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.SAND_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/sand/manage/SandManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/sand/manage/mch/SandDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'cert'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.SHENG_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/sheng/manage/ShengPayManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/sheng/config/ShengMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/sheng/manage/mch/ShengMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.YIZHIFU_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/yizhifubj/manage/YizhifubjManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(
      () => import('#/views/payment/channel/yizhifubj/manage/mch/YizhifubjDirectMchManage.vue'),
    ),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.YOUZAN_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/youzan/manage/YouzanManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/youzan/manage/mch/YouzanDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'appId'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.YSEP_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/ysep/manage/YsepManage.vue')),
    merchantParamGroups: ['mchIdentity', 'cert'],
    platformConfig: 'wxApp',
  },
  [ProductEnum.YSEQT_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/ysep/manage/YseqtManage.vue')),
    merchantParamGroups: ['mchIdentity', 'cert'],
    platformConfig: 'wxApp',
  },

  // ===== 无平台级配置: 每通道一份商户型工作台(通道商户入口) =====
  // 富友 H5 聚合收银台: 与 fuyou_pay 服务商档区分, 走 rsa 建档接口, 不绑定微信应用
  [ProductEnum.FUYOU_H5]: {
    console: asyncPage(() => import('#/views/payment/channel/fuyou/manage/FuyouH5Manage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/fuyou/manage/mch/FuyouH5MchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.ALIPAY]: {
    console: asyncPage(() => import('#/views/payment/channel/alipay/manage/AlipayDirectManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/alipay/config/AlipayDirectMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/alipay/manage/mch/AlipayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'appId', 'signKey'],
    complaint: true,
    platformConfig: 'none',
  },
  [ProductEnum.WECHAT_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/wechat/manage/WechatDirectManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/wechat/config/WechatDirectMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/wechat/manage/mch/WechatDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'appId', 'cert'],
    complaint: true,
    platformConfig: 'none',
  },
  [ProductEnum.DOUYIN_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/douyin/manage/DouyinManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/douyin/config/DouyinMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/douyin/manage/DouyinDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'appId', 'cert'],
    platformConfig: 'none',
  },
  [ProductEnum.UNION_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/union/manage/UnionManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/union/config/UnionMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/union/manage/UnionMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'cert'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_QRCODE]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_JSAPI]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_APP]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_MINI]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_H5]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMS_BARCODE]: {
    console: asyncPage(() => import('#/views/payment/channel/ums/manage/UmsManage.vue')),
    createComponent: UmsMchCreateConfig,
    manageComponent: UmsDirectMchManage,
    merchantParamGroups: ['mchIdentity', 'terminalNo', 'appId', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.STRIPE_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/stripe/manage/StripeManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/stripe/manage/StripeMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/stripe/manage/StripeMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'callback'],
    platformConfig: 'none',
  },
  [ProductEnum.YEE_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/yeepay/manage/YeepayManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/yeepay/config/YeepayMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/yeepay/manage/mch/YeepayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.EASY_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/easypay/manage/EasyPayManage.vue')),
    createComponent: asyncPage(() => import('#/views/payment/channel/easypay/config/EasyPayMchCreateConfig.vue')),
    manageComponent: asyncPage(() => import('#/views/payment/channel/easypay/manage/mch/EasyPayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },

  // ===== 无平台级配置: 建档与商户工作台均已实现(按通道逐个接入) =====
  [ProductEnum.CPCN_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/cpcn/manage/CpcnManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/cpcn/manage/mch/CpcnDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.DUOLABAO_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/duolabao/manage/DuolabaoManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/duolabao/manage/mch/DuolabaoDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.FUBEI_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/fubei/manage/FubeiManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/fubei/manage/mch/FubeiDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.HELI_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/helipay/manage/HelipayManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/helipay/manage/mch/HelipayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey', 'cert'],
    platformConfig: 'none',
  },
  [ProductEnum.JEE_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/jeepay/manage/JeepayManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/jeepay/manage/mch/JeepayMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.JL_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/jlpay/manage/JlpayManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/jlpay/manage/mch/JlpayDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.KUAIQIAN_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/kuaiqian/manage/KuaiqianManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/kuaiqian/manage/mch/KuaiqianDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.LONG_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/long/manage/LongManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/long/manage/mch/LongDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.SHOUQIANBA]: {
    console: asyncPage(() => import('#/views/payment/channel/shouqianba/manage/ShouqianbaManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(
      () => import('#/views/payment/channel/shouqianba/manage/mch/ShouqianbaDirectMchManage.vue'),
    ),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.UMF_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/umfpay/manage/UmfpayManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/umfpay/manage/mch/UmfpayDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.XINGYI_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/xingyi/manage/XingyiManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/xingyi/manage/mch/XingyiDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.YISHENG_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/yisheng/manage/YishengManage.vue')),
    createComponent: GenericDirectMchCreateConfig,
    manageComponent: asyncPage(() => import('#/views/payment/channel/yisheng/manage/mch/YishengDirectMchManage.vue')),
    merchantParamGroups: ['mchIdentity', 'signKey'],
    platformConfig: 'none',
  },
  [ProductEnum.ALLIN_CLOUD]: { merchantParamGroups: ['mchIdentity', 'signKey'], platformConfig: 'none' },
  [ProductEnum.ALLIN_CASHIER]: { merchantParamGroups: ['mchIdentity', 'signKey'], platformConfig: 'none' },
  [ProductEnum.ALLIN_PAYFUND]: { merchantParamGroups: ['mchIdentity', 'signKey'], platformConfig: 'none' },
  [ProductEnum.ALLIN_DIRECT]: { merchantParamGroups: ['mchIdentity', 'signKey'], platformConfig: 'none' },

  // ===== 模拟通道(仅 DEV 装配): 共用工作台, 直连/服务商语义在组件内区分 =====
  [ProductEnum.MOCK_PAY]: {
    console: asyncPage(() => import('#/views/payment/channel/mock/MockManage.vue')),
    createComponent: MockMchCreateConfig,
    manageComponent: MockMchManage,
    platformConfig: 'none',
  },
  [ProductEnum.MOCK_ISV]: {
    console: asyncPage(() => import('#/views/payment/channel/mock/MockManage.vue')),
    createComponent: MockMchCreateConfig,
    manageComponent: MockMchManage,
    platformConfig: 'none',
  },

  // ===== 规划中(通道未实连): 保留登记以区分"未实连"与"未实现页面" =====
  [ProductEnum.PAY_PAL]: { platformConfig: 'none' },
  [ProductEnum.AIRWALLEX]: { platformConfig: 'none' },
  [ProductEnum.PAYSSION]: { platformConfig: 'none' },
  [ProductEnum.WORLDFIRST]: { platformConfig: 'none' },
  [ProductEnum.LIANLIAN_GLOBAL]: { platformConfig: 'none' },
  [ProductEnum.PINGPONG]: { platformConfig: 'none' },
};

/// 取产品能力登记项(未登记产品回退通用落地页形态)
export function getProductConsole(product?: string): ProductConsoleEntry {
  if (!product) {
    return DEFAULT_ENTRY;
  }
  return productConsoleRegistry[product] ?? DEFAULT_ENTRY;
}

/// 产品是否具备投诉能力(未登记视为不具备)
export function supportsComplaint(product?: string): boolean {
  return !!getProductConsole(product).complaint;
}
