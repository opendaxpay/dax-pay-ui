import type { DirectChannelApiUrls } from '#/api/payment/channel/common/direct-channel.api';

import { ProductEnum } from '#/enums/payment';

/// # 直连通道建档表单 schema
///
/// 首批 6 个通道的建档参数同构: `mchNo + channelMerchantName + product + 1~3 个身份字段`,
/// 身份字段创建后不可改, 密钥字段由密钥配置单独维护; 因此以 schema 驱动一个通用表单,
/// 避免 20+ 份近似组件复制。新增通道只需在 [directChannelSchemas] 增加一条。

/// 字段控件类型
/// - text: 单行输入
/// - password: 密码输入(证书密码/终端密钥等)
/// - textarea: 多行文本(私钥/公钥等)
/// - upload: 文本域 + 文件读取(证书/密钥文件内容转文本后提交)
export type DirectChannelFieldType = 'password' | 'text' | 'textarea' | 'upload';

export interface DirectChannelField {
  /// 提交给后端的字段名(必须与后端 param 同名)
  field: string;
  /// 文案 key(共享语义字典, 见 payment.constant.product.productConsole.field.*)
  labelKey: string;
  /// 是否必填(首次配置时校验; 已配置过的敏感字段留空表示不修改)
  required?: boolean;
  type?: DirectChannelFieldType;
}

export interface DirectChannelSchema {
  /// 接口地址覆盖(少数通道路径与默认规则不同时使用)
  apiUrls?: DirectChannelApiUrls;
  /// 通道编码(用于拼装管理端接口路径)
  channel: string;
  /// 身份字段(建档时录入, 创建后不可修改)
  identityFields: DirectChannelField[];
  /// 密钥字段(建档后单独维护)
  keyFields: DirectChannelField[];
  /// 产品编码
  product: string;
  /// 密钥配置是否按沙箱/生产双环境存行(默认 true); false 时查询与保存均不携带 sandbox
  sandboxScoped?: boolean;
}

const label = (name: string) => `payment.constant.product.productConsole.field.${name}`;

/// 构造字段: 后端字段名 + 共享语义标签名
function f(
  field: string,
  labelName: string,
  type: DirectChannelFieldType = 'text',
  required = false,
): DirectChannelField {
  return { field, labelKey: label(labelName), required, type };
}

/// 产品 → 建档 schema(仅覆盖已实现通用建档的通道)
export const directChannelSchemas: Record<string, DirectChannelSchema> = {
  // 宝付: 身份=商户号/终端号; 密钥=商户 pfx/密码 + 平台证书 + 聚合交易商户号
  [ProductEnum.BAOFU_PAY]: {
    channel: 'baofu',
    product: ProductEnum.BAOFU_PAY,
    identityFields: [f('merId', 'mchId', 'text', true), f('terId', 'terminalNo')],
    keyFields: [
      f('merchantCertPfx', 'certPfx', 'upload', true),
      f('merchantCertPassword', 'certPassword', 'password', true),
      f('platformCert', 'platformCert', 'upload', true),
      f('subMchId', 'subMchId'),
    ],
  },
  // 中金: 身份=机构编号; 密钥=网关地址/分账子商户号 + 商户 pfx/密码 + 平台证书
  [ProductEnum.CPCN_PAY]: {
    channel: 'cpcn',
    product: ProductEnum.CPCN_PAY,
    identityFields: [f('institutionId', 'institutionId', 'text', true)],
    keyFields: [
      f('gatewayUrl', 'gatewayUrl'),
      f('appointMerchantIds', 'appointMchIds'),
      f('merchantCertPfx', 'certPfx', 'upload', true),
      f('merchantCertPassword', 'certPassword', 'password', true),
      f('platformCert', 'platformCert', 'upload', true),
    ],
  },
  // 嘉联: 身份=应用ID/商户号/终端号; 密钥=商户私钥 + 平台公钥 + 终端号
  [ProductEnum.JL_PAY]: {
    channel: 'jlpay',
    product: ProductEnum.JL_PAY,
    identityFields: [f('appId', 'appId', 'text', true), f('mchId', 'mchId', 'text', true), f('termNo', 'terminalNo')],
    keyFields: [
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('platformPublicKey', 'publicKey', 'textarea', true),
      f('termNo', 'terminalNo'),
    ],
  },
  // 连连: 身份=商户编号/二级商户号/收款方/业务类型; 密钥=商户私钥 + 平台公钥 + 业务参数
  [ProductEnum.LLIAN_PAY]: {
    channel: 'llianpay',
    product: ProductEnum.LLIAN_PAY,
    identityFields: [
      f('mchId', 'mchId', 'text', true),
      f('subMchid', 'subMchId'),
      f('payeeUid', 'payeeUid'),
      f('busiType', 'busiType'),
    ],
    keyFields: [
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('llianpayPublicKey', 'publicKey', 'textarea', true),
      f('subMchid', 'subMchId'),
      f('payeeUid', 'payeeUid'),
      f('busiType', 'busiType'),
    ],
  },
  // 杉德: 身份=商户编号/市场产品编码; 密钥=商户 pfx/密码 + 杉德公钥证书 + 市场产品编码
  [ProductEnum.SAND_PAY]: {
    channel: 'sand',
    product: ProductEnum.SAND_PAY,
    identityFields: [f('mid', 'mchId', 'text', true), f('marketProduct', 'marketProduct')],
    keyFields: [
      f('merchantCertPfx', 'certPfx', 'upload', true),
      f('merchantCertPassword', 'certPassword', 'password', true),
      f('sandCert', 'platformCert', 'upload', true),
      f('marketProduct', 'marketProduct'),
    ],
  },
  // 收钱吧: 身份=终端号/操作员; 密钥=终端密钥 + 操作员
  [ProductEnum.SHOUQIANBA]: {
    channel: 'shouqianba',
    product: ProductEnum.SHOUQIANBA,
    identityFields: [f('terminalSn', 'terminalNo', 'text', true), f('operator', 'operator')],
    keyFields: [f('terminalKey', 'terminalKey', 'password', true), f('operator', 'operator')],
  },

  // ===== 第二批: 聚合/直连通道(管理端路径同为 /admin/{channel}/direct-channel-merchant) =====

  // 哆啦宝: 身份=客户编号/门店号/代理商号; 密钥=接入密钥/密钥 + 门店号/代理商号
  [ProductEnum.DUOLABAO_PAY]: {
    channel: 'duolabao',
    product: ProductEnum.DUOLABAO_PAY,
    identityFields: [f('customerNum', 'customerNo', 'text', true), f('shopNum', 'shopNo'), f('agentNum', 'agentNo')],
    keyFields: [
      f('accessKey', 'accessKey', 'text', true),
      f('secretKey', 'secretKey', 'password', true),
      f('shopNum', 'shopNo'),
      f('agentNum', 'agentNo'),
    ],
  },

  // 易票联: 身份=客户编号/通道商户号; 密钥=签约号 + 商户私钥 + 平台证书
  [ProductEnum.EPAY_LINKS]: {
    channel: 'epaylinks',
    product: ProductEnum.EPAY_LINKS,
    identityFields: [f('customerCode', 'customerNo', 'text', true), f('channelMchtNo', 'channelMchNo')],
    keyFields: [
      f('signNo', 'signNo', 'text', true),
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('platformCert', 'platformCert', 'upload', true),
    ],
  },

  // 付呗: 身份=应用ID/商户号/门店号; 密钥=应用密钥 + 门店号
  [ProductEnum.FUBEI_PAY]: {
    channel: 'fubei',
    product: ProductEnum.FUBEI_PAY,
    identityFields: [f('appId', 'appId', 'text', true), f('merchantId', 'mchId', 'text', true), f('storeId', 'shopNo')],
    keyFields: [f('appSecret', 'appSecret', 'password', true), f('storeId', 'shopNo')],
  },

  // 快钱: 身份=会员编号/渠道会员编号/商户号/终端号; 密钥=两份证书与密码 + SSL 证书 + 商户号/终端号
  [ProductEnum.KUAIQIAN_PAY]: {
    channel: 'kuaiqian',
    product: ProductEnum.KUAIQIAN_PAY,
    identityFields: [
      f('memberCode', 'memberNo', 'text', true),
      f('vendorMemberCode', 'vendorMemberNo'),
      f('merchantId', 'mchId'),
      f('terminalId', 'terminalNo'),
    ],
    keyFields: [
      f('merchantCertPfx', 'certPfx', 'upload', true),
      f('merchantCertPassword', 'certPassword', 'password', true),
      f('platformCert', 'platformCert', 'upload', true),
      f('sslCertP12', 'sslCertP12', 'upload'),
      f('sslCertPassword', 'sslCertPassword', 'password'),
      f('merchantId', 'mchId'),
      f('terminalId', 'terminalNo'),
    ],
  },

  // 建行龙支付: 身份=商户号/柜员号/分行号; 密钥=商户公钥 + 平台公钥
  [ProductEnum.LONG_PAY]: {
    channel: 'long',
    product: ProductEnum.LONG_PAY,
    identityFields: [f('merchantId', 'mchId', 'text', true), f('posId', 'posNo'), f('branchId', 'branchNo')],
    keyFields: [
      f('merchantPublicKey', 'merchantPublicKey', 'textarea', true),
      f('ccbPublicKey', 'publicKey', 'textarea', true),
    ],
  },

  // 联动优势: 身份=商户号; 密钥=商户私钥 + 平台公钥
  [ProductEnum.UMF_PAY]: {
    channel: 'umfpay',
    product: ProductEnum.UMF_PAY,
    identityFields: [f('merId', 'mchId', 'text', true)],
    keyFields: [
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('platformPublicKey', 'publicKey', 'textarea', true),
    ],
  },

  // 星驿付: 身份=代理商号/客户号; 密钥=商户公钥
  [ProductEnum.XINGYI_PAY]: {
    channel: 'xingyi',
    product: ProductEnum.XINGYI_PAY,
    identityFields: [f('agetId', 'agentNo'), f('custId', 'customerNo', 'text', true)],
    keyFields: [f('merchantPublicKey', 'merchantPublicKey', 'textarea', true)],
  },

  // 易生支付: 身份=合作方编号/商户号; 密钥=商户私钥 + 平台公钥
  [ProductEnum.YISHENG_PAY]: {
    channel: 'yisheng',
    product: ProductEnum.YISHENG_PAY,
    identityFields: [f('partner', 'partnerNo', 'text', true), f('merchantId', 'mchId', 'text', true)],
    keyFields: [
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('platformPublicKey', 'publicKey', 'textarea', true),
    ],
  },

  // 首信易: 身份=商户号; 密钥=合作方编号/报备流水号 + 商户证书与密码 + 平台证书
  [ProductEnum.YIZHIFU_PAY]: {
    channel: 'yizhifubj',
    product: ProductEnum.YIZHIFU_PAY,
    identityFields: [f('merchantId', 'mchId', 'text', true)],
    keyFields: [
      f('partnerId', 'partnerNo'),
      f('reportSerialNo', 'reportSerialNo'),
      f('certPfx', 'certPfx', 'upload', true),
      f('certPassword', 'certPassword', 'password', true),
      f('platformCert', 'platformCert', 'upload', true),
    ],
  },

  // 有赞: 身份=商户号; 密钥=商户私钥 + 平台公钥 + 公钥ID
  [ProductEnum.YOUZAN_PAY]: {
    channel: 'youzan',
    product: ProductEnum.YOUZAN_PAY,
    identityFields: [f('merchantId', 'mchId', 'text', true)],
    keyFields: [
      f('merchantPrivateKey', 'privateKey', 'textarea', true),
      f('platformPublicKey', 'publicKey', 'textarea', true),
      f('publicKeyId', 'publicKeyId', 'text', true),
    ],
  },

  // ===== 第三批: 路径或结构与默认规则不同的通道 =====

  // 合利宝: 建档仅名称(无身份字段), 密钥=客户编号/子客户编号 + 签名密钥 + 公众/小程序 AppId + 报备ID
  // 接口为 /channel-merchant + /key-config, 且密钥不区分沙箱/生产
  [ProductEnum.HELI_PAY]: {
    channel: 'helipay',
    product: ProductEnum.HELI_PAY,
    sandboxScoped: false,
    apiUrls: {
      create: '/admin/helipay/channel-merchant/create',
      find: '/admin/helipay/key-config/find-config',
      save: '/admin/helipay/key-config/save-config',
    },
    identityFields: [],
    keyFields: [
      f('customerNumber', 'customerNo', 'text', true),
      f('subCustomerNumber', 'subCustomerNo'),
      f('signKey', 'signKey', 'textarea', true),
      f('publicAppId', 'publicAppId'),
      f('h5AppId', 'h5AppId'),
      f('reportId', 'reportId'),
    ],
  },

  // Jeepay: 建档仅名称; 密钥=服务地址 + Jeepay 商户号 + 应用ID/密钥(不区分沙箱/生产)
  [ProductEnum.JEE_PAY]: {
    channel: 'jeepay',
    product: ProductEnum.JEE_PAY,
    sandboxScoped: false,
    apiUrls: {
      create: '/admin/jeepay/channel-merchant/create',
      find: '/admin/jeepay/key-config/find-config',
      save: '/admin/jeepay/key-config/save-config',
    },
    identityFields: [],
    keyFields: [
      f('serverUrl', 'serverUrl', 'text', true),
      f('jeepayMchNo', 'mchId', 'text', true),
      f('appId', 'appId', 'text', true),
      f('appSecret', 'appSecret', 'password', true),
    ],
  },

  // 富友互联网直连: 身份=富友商户号; 密钥=富友商户号 + 商户私钥/富友公钥
  // 接口为 /rsa-channel-merchant + /rsa-key-config
  [ProductEnum.FUYOU_INTERNET]: {
    channel: 'fuyou',
    product: ProductEnum.FUYOU_INTERNET,
    sandboxScoped: false,
    apiUrls: {
      create: '/admin/fuyou/rsa-channel-merchant/create',
      find: '/admin/fuyou/rsa-key-config/find-config',
      save: '/admin/fuyou/rsa-key-config/save-config',
    },
    identityFields: [f('mchntCd', 'mchId', 'text', true)],
    keyFields: [
      f('mchntCd', 'mchId'),
      f('privateKey', 'privateKey', 'textarea', true),
      f('publicKey', 'publicKey', 'textarea', true),
    ],
  },

  // 富友 H5 聚合收银台: 与富友互联网直连共用 rsa 通道商户与密钥表(按产品建行),
  // 身份/密钥字段同构, 仅产品编码不同
  [ProductEnum.FUYOU_H5]: {
    channel: 'fuyou',
    product: ProductEnum.FUYOU_H5,
    sandboxScoped: false,
    apiUrls: {
      create: '/admin/fuyou/rsa-channel-merchant/create',
      find: '/admin/fuyou/rsa-key-config/find-config',
      save: '/admin/fuyou/rsa-key-config/save-config',
    },
    identityFields: [f('mchntCd', 'mchId', 'text', true)],
    keyFields: [
      f('mchntCd', 'mchId'),
      f('privateKey', 'privateKey', 'textarea', true),
      f('publicKey', 'publicKey', 'textarea', true),
    ],
  },
};

/// 取产品建档 schema(未覆盖的通道返回 undefined)
export function getDirectChannelSchema(product?: string): DirectChannelSchema | undefined {
  return product ? directChannelSchemas[product] : undefined;
}
