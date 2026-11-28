/** 自动分账配置行(应用 × 通道商户, 一个组合一条规则) */
export interface AllocAutoConfigRow {
  /** 通道商户号 */
  channelMchNo: string;
  /** 通道商户名称(只读展示, 由通道商户候选反解) */
  channelMerchantName?: string;
  /** 延迟秒数(前端按分钟录入, 提交时乘 60; 留空走后端默认 30 分钟) */
  delaySeconds?: number;
  /** 是否启用 */
  enabled: boolean;
  /** 分账组主键 */
  groupId?: string;
  /** 分账组名称(只读展示) */
  groupName?: string;
  /** 分账组编号(只读展示) */
  groupNo?: string;
  /** 所属商户号(运营端按商户收窄通道商户候选) */
  mchNo?: string;
  /** 支付产品编码(只读展示, 由通道商户候选反解) */
  product?: string;
}

/** 自动分账规则保存行(批量全量覆盖的提交集合元素) */
export interface AllocAutoRuleSaveItem {
  /** 通道商户号 */
  channelMchNo: string;
  /** 延迟秒数(空值走后端默认 1800 秒, 实际落库还会与通道最小间隔取大) */
  delaySeconds?: number;
  /** 是否启用 */
  enabled?: boolean;
  /** 分账组主键(必填, 组须属于该通道商户) */
  groupId?: string;
}

/** 可添加的通道商户候选(仅支持分账的产品) */
export interface AllocAutoChannelOption {
  /** 通道商户号 */
  channelMchNo: string;
  /** 下拉展示名(名称缺失时回退编号) */
  label: string;
  /** 归属商户号(运营端由应用反解后收窄候选) */
  mchNo?: string;
  /** 支付产品编码 */
  product?: string;
}

/** 分账组候选(按通道商户懒加载) */
export interface AllocAutoGroupOption {
  /** 是否默认组(自动分账未指定分账组时使用) */
  defaultGroup?: boolean;
  /** 主键 */
  id: string;
  /** 分账组名称 */
  name: string;
}

/** 自动分账任务分页查询参数(抽屉固定应用 + 通道商户) */
export interface AllocAutoTaskPageQuery {
  /** 应用号 */
  appId: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 页码 */
  pageNo: number;
  /** 每页条数 */
  pageSize: number;
  /** 任务状态(pending/processing/done/skipped/failed) */
  status?: string;
  /** 原支付资金交易号(模糊匹配) */
  tradeNo?: string;
}

/** 自动分账任务记录(执行记录抽屉行) */
export interface AllocAutoTaskRecord {
  /** 分账单号(发起成功后回写) */
  allocNo?: string;
  /** 应用号(按命中规则回带) */
  appId?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 执行次数(任务改期累加) */
  execCount?: number;
  /** 完成时间(终态写入) */
  finishTime?: string;
  /** 主键 */
  id?: string;
  /** 商户编号 */
  mchNo?: string;
  /** 计划执行时间 */
  planTime?: string;
  /** 处理说明(跳过/失败原因) */
  reason?: string;
  /** 任务状态(pending/processing/done/skipped/failed) */
  status?: string;
  /** 原支付资金交易号 */
  tradeNo?: string;
  /** 更新时间 */
  updateTime?: string;
}

/**
 * 自动分账配置卡适配器
 *
 * 规则/任务端点由各端注入(运营端 /admin/*, 商户端 /mch/*),
 * 共享组件只负责交互与展示, 不感知端点。
 */
export interface AllocAutoConfigAdapter {
  /** 查询该应用全部规则行 */
  listByApp(appId: string): Promise<AllocAutoConfigRow[]>;
  /** 可添加的通道商户候选(运营端按应用归属商户收窄, 商户端由登录态限定) */
  loadChannelMchOptions(appId: string): Promise<AllocAutoChannelOption[]>;
  /** 分账组候选(按通道商户懒加载) */
  loadGroupOptions(channelMchNo: string): Promise<AllocAutoGroupOption[]>;
  /** 全量覆盖保存(未提交的已存在行会被删除), 返回保存后的规则行 */
  saveBatch(appId: string, rules: AllocAutoRuleSaveItem[]): Promise<AllocAutoConfigRow[]>;
  /** 分页查询执行记录 */
  taskPage(query: AllocAutoTaskPageQuery): Promise<{ records: AllocAutoTaskRecord[]; total: number }>;
  /** 重新执行任务(仅跳过/失败可重试) */
  taskRetry(id: string): Promise<void>;
}
