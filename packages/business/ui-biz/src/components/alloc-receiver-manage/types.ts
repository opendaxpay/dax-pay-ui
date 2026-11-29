import type { ChannelMchOption, MchEntity, PageResult } from '../../types/web';
import type { MerchantOptionLoader } from '../merchant-select';

/** 应用选择模式(按支付产品区分) */
export type AllocReceiverAppMode = 'alipay' | 'douyin' | 'none' | 'wechat-isv' | 'wechat-merchant';

/** 产品级接收方配置(两端仅在端点上不同, 产品差异在此声明) */
export interface AllocReceiverProductConfig {
  /**
   * 是否支持发起分账(服务商产品只做接收方报备与分账组预配置, 为 false)
   *
   * 与后端 AllocCapabilityService#supports(ProductEnum) 同口径; 页头能力标签与
   * 个人 openid 姓名必填规则均以此为准, 避免前端写死产品编码。
   */
  allocSupported: boolean;
  /** 应用选择器形态 */
  appMode: AllocReceiverAppMode;
  /** 是否有分账关系类型(微信/抖音) */
  hasRelation: boolean;
  /** 接收方类型可选值 */
  receiverTypes: string[];
  /** 微信服务商是否必须选择服务商应用(商户端由后端按产品默认绑定解析, 为 false) */
  spAppRequired: boolean;
}

/**
 * 通道上下文(通道商户工作台子页传入, 公共页不传)
 *
 * 仅用于页头身份标识与能力提示; 产品仍以 fixedProduct(s) 或选中通道商户反解为准,
 * 不在上下文里重复传产品, 避免 mock 直连/服务商共用页时出现“页头产品与列表不一致”。
 */
export interface AllocChannelContext {
  /** 通道编码(wechat/alipay/douyin/mock), 用于页头配色与图标字 */
  channel: string;
}

/** 分账接收方结果(各产品字段并集, 通道差异字段按模式为空) */
export interface AllocReceiverResult extends MchEntity {
  /** 接收方别名(本地备注, 不上送通道) */
  alias?: string;
  /** 绑定成功时间 */
  bindTime?: string;
  /** 绑定所用微信/抖音应用 appid(直连) */
  channelAppId?: string;
  /** 自定义分账关系名 */
  customRelation?: string;
  /** 发起绑定的支付宝应用引用(支付宝直连) */
  directAppRefId?: string;
  /** 最近一次绑定/解绑失败原因 */
  errorMsg?: string;
  /** 接收方账号(解密后明文) */
  receiverAccount?: string;
  /** 接收方名称 */
  receiverName?: string;
  /** 接收方类型(MERCHANT_ID/PERSONAL_OPENID/PERSONAL_SUB_OPENID/USER_ID/LOGIN_NAME) */
  receiverType?: string;
  /** 分账关系类型(微信/抖音) */
  relationType?: string;
  /** 服务商应用 appid(微信服务商) */
  spAppId?: string;
  /** 绑定状态(bound/unbound/fail) */
  status?: string;
  /** 子商户应用 appid(微信服务商) */
  subAppId?: string;
  /** 解绑成功时间 */
  unbindTime?: string;
}

/** 分账接收方分页查询参数(后端 page 端点, 按产品分派) */
export interface AllocReceiverPageParam {
  /** 通道商户号 */
  channelMchNo: string;
  /** 当前页 */
  current?: number;
  /** 所属商户号(运营端) */
  mchNo?: string;
  /** 每页条数 */
  size?: number;
}

/** 分账接收方新增(绑定)参数(通道差异字段按模式收集) */
export interface AllocReceiverCreateParam {
  /** 接收方别名(本地备注, 不上送通道, 可后续修改) */
  alias?: string;
  /** 发起绑定的支付宝应用引用(支付宝直连) */
  appRefId?: string;
  /** 绑定所用应用 appid(微信直连/抖音) */
  channelAppId?: string;
  /** 通道商户号 */
  channelMchNo: string;
  /** 自定义分账关系名(relationType=custom 时必填) */
  customRelation?: string;
  /** 商户号(商户端可不传, 后端以登录商户强制覆盖) */
  mchNo?: string;
  /** 接收方账号 */
  receiverAccount: string;
  /** 接收方名称 */
  receiverName?: string;
  /** 接收方类型 */
  receiverType: string;
  /** 分账关系类型(微信/抖音必填) */
  relationType?: string;
  /** 服务商应用 appid(微信服务商) */
  spAppId?: string;
  /** 子商户应用 appid(微信服务商, PERSONAL_SUB_OPENID 时必填) */
  subAppId?: string;
}

/** 分账接收方重新绑定参数(应用字段留空则沿用落库值) */
export interface AllocReceiverBindParam {
  /** 发起绑定的支付宝应用引用(支付宝直连) */
  appRefId?: string;
  /** 绑定所用应用 appid(微信直连/抖音) */
  channelAppId?: string;
  /** 服务商应用 appid(微信服务商) */
  spAppId?: string;
  /** 子商户应用 appid(微信服务商) */
  subAppId?: string;
}

/** 应用下拉选项 */
export interface AllocReceiverAppOption {
  /** 展示名 */
  label: string;
  /** 提交值 */
  value: string;
}

/** 应用下拉选项集合(按模式使用, 未用到的为空数组) */
export interface AllocReceiverAppOptions {
  /** 绑定应用(微信直连/抖音/支付宝直连) */
  appOptions: AllocReceiverAppOption[];
  /** 服务商应用(微信服务商) */
  spAppOptions: AllocReceiverAppOption[];
  /** 子商户应用(微信服务商) */
  subAppOptions: AllocReceiverAppOption[];
}

/** 应用下拉加载上下文 */
export interface AllocReceiverAppOptionContext {
  /** 应用选择模式 */
  appMode: AllocReceiverAppMode;
  /** 通道商户号 */
  channelMchNo: string;
  /** 所属商户号(运营端必传) */
  mchNo?: string;
  /** 支付产品编码 */
  product: string;
}

/** 分账接收方扫码授权参数(应用传原始 appId, 后端解析) */
export interface AllocReceiverScanAuthParam {
  /** 绑定应用 appId(微信直连/抖音, openid 为该应用维度) */
  channelAppId?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 商户号(商户端可不传, 后端以登录商户强制覆盖) */
  mchNo?: string;
  /** 支付产品编码(wechat_pay/wechat_isv/alipay/alipay_isv/douyin_pay) */
  product: string;
  /** 接收方类型(PERSONAL_OPENID/PERSONAL_SUB_OPENID/USER_ID) */
  receiverType: string;
  /** 服务商应用 appId(微信服务商, PERSONAL_OPENID 维度) */
  spAppId?: string;
  /** 子商户应用 appId(微信服务商, PERSONAL_SUB_OPENID 维度) */
  subAppId?: string;
}

/** 扫码授权链接结果 */
export interface AllocReceiverScanAuthUrlResult {
  /** 授权访问链接 */
  authUrl?: string;
  /** 查询标识码 */
  queryCode?: string;
}

/** 扫码授权结果 */
export interface AllocReceiverScanAuthResult {
  /** OpenId(微信/抖音) */
  openId?: string;
  /** 状态 waiting/success/fail/not_exist */
  status?: string;
  /** 用户ID(支付宝 2088) */
  userId?: string;
}

/**
 * 通道商户下拉选项
 *
 * 扩展通用通道商户选项, 携带归属商户号: 运营端创建接收方/扫码授权需要 mchNo,
 * 直接从选中的通道商户解析, 避免再让用户重复选择商户。
 */
export interface AllocReceiverChannelOption extends ChannelMchOption {
  /** 归属商户号(运营端创建/扫码需要, 由通道商户结果带出) */
  mchNo?: string;
}

/**
 * 分账接收方管理接口适配器
 *
 * 由各端注入(运营端 /admin/{wechat|alipay|douyin|mock}/...-alloc-receiver, 商户端 /mch/...);
 * 接收方端点按支付产品分派(产品差异由 [AllocReceiverProductConfig] 声明), 共享组件只负责交互与展示;
 * 各方法返回已解包的业务数据(不是 axios 响应体), 便于组件内直接消费。
 */
export interface AllocReceiverApiAdapter {
  /** 重新绑定(绑定失败/已解绑状态, 可更换绑定所用应用) */
  bind: (product: string, id: string, data?: AllocReceiverBindParam) => Promise<void>;
  /** 新增并绑定接收方(同步调通道, 失败记录保留) */
  create: (product: string, data: AllocReceiverCreateParam) => Promise<void>;
  /** 应用下拉加载(按产品模式分派各通道应用接口) */
  loadAppOptions: (ctx: AllocReceiverAppOptionContext) => Promise<AllocReceiverAppOptions>;
  /**
   * 通道商户下拉(仅含已接入接收方的产品, 组件内再按固定产品收窄到本通道产品)
   *
   * 通道子页只固定一个产品时, 组件直接以该产品决定端点(不依赖选中通道商户反解);
   * 固定多个产品(mock 的 mock_pay/mock_isv 共用子页)时仍按选中通道商户反解。
   */
  loadChannelMchOptions: (mchNo?: string) => Promise<AllocReceiverChannelOption[]>;
  /** 商户下拉加载器(运营端商户筛选与上下文名称回显使用; 商户端不传) */
  merchantLoader?: MerchantOptionLoader;
  /** 分页查询 */
  page: (product: string, params: AllocReceiverPageParam) => Promise<PageResult<AllocReceiverResult>>;
  /** 产品 → 接收方配置映射 */
  productConfig: Record<string, AllocReceiverProductConfig>;
  /** 删除(仅绑定失败/已解绑状态) */
  remove: (product: string, id: string) => Promise<void>;
  /** 生成扫码授权链接 */
  scanGenerateUrl: (data: AllocReceiverScanAuthParam) => Promise<AllocReceiverScanAuthUrlResult | undefined>;
  /** 轮询扫码授权结果 */
  scanQueryResult: (queryCode: string) => Promise<AllocReceiverScanAuthResult | undefined>;
  /** 解绑(已绑定状态, 保留记录) */
  unbind: (product: string, id: string) => Promise<void>;
  /** 修改别名(纯本地备注, 不上送通道; 传空串即清空) */
  updateAlias: (product: string, id: string, alias: string) => Promise<void>;
}
