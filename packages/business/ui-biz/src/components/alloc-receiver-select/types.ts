/** 分账接收方下拉选项(后端 options 端点裁剪, 仅已绑定档案) */
export interface AllocReceiverOptionItem {
  /** 绑定应用 appId(无应用维度或商户类型可为空) */
  channelAppId?: string;
  /** 接收方档案主键 */
  id?: string;
  /** 接收方账号(明文) */
  receiverAccount?: string;
  /** 接收方名称 */
  receiverName?: string;
  /** 接收方类型(MERCHANT_ID/PERSONAL_OPENID/PERSONAL_SUB_OPENID/USER_ID/LOGIN_NAME) */
  receiverType?: string;
  /** 绑定状态(bound/unbound/fail) */
  status?: string;
}

/** 分账接收方下拉查询参数(按原支付订单定位通道商户) */
export interface AllocReceiverOptionQuery {
  /** 原支付订单的通道商户号 */
  channelMchNo?: string;
  /** 关键字: 接收方名称/账号模糊匹配 */
  keyword?: string;
  /** 返回条数上限(后端 options 端点固定返回命中集合, 仅用于前端提示) */
  limit?: number;
  /** 所属商户号(运营端代发必传) */
  mchNo?: string;
  /** 支付产品编码(前端据此分派接收方端点, 不透传后端) */
  product?: string;
}

/**
 * 分账接收方下拉数据加载器
 *
 * 由各端注入(运营端/商户端接口路径不同), 共享组件只负责交互与展示。
 */
export type AllocReceiverOptionLoader = (
  query: AllocReceiverOptionQuery,
) => Promise<{ records: AllocReceiverOptionItem[]; total?: number }>;
