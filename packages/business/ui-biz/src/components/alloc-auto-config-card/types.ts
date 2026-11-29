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
 * 自动分账配置卡受控属性
 *
 * 规则行由宿主页持有并经 v-model 传入(保存也由宿主页统一发起),
 * 卡片只负责候选加载、行内编辑与执行记录抽屉, 不内置加载/保存。
 */
export interface AllocAutoConfigCardProps {
  /** 自动分账接口适配器(各端注入端点) */
  adapter: AllocAutoConfigAdapter;
  /** 应用号(规则按应用维度维护) */
  appId: string;
  /** 是否可进入编辑态(只读空态引导按钮是否可用, 由宿主按管理权限与加载状态判定) */
  canEdit?: boolean;
  /** 是否允许维护(分账管理权限, 控制行内控件与任务重试入口) */
  canManage?: boolean;
  /** 是否处于页面编辑态(只读态仅展示文本) */
  editing?: boolean;
  /** 页面数据加载中(避免父级加载期间闪现空态) */
  loading?: boolean;
  /** 商户号(预留: 运营端按商户收窄通道商户候选, 暂不参与逻辑) */
  mchNo?: string;
  /** 规则行(v-model, 页面统一保存) */
  modelValue?: AllocAutoConfigRow[];
  /** 无卡壳模式(抽屉等自带容器时传 true, 去掉 a-card 外壳与「自动分账」标题, 避免大卡套小卡) */
  plain?: boolean;
}

/** 自动分账配置卡事件 */
export interface AllocAutoConfigCardEmits {
  /** 只读空态点击「配置自动分账」, 由宿主页进入编辑态 */
  'edit': [];
  /** 规则行变更(v-model 回写, 保存由宿主页统一发起) */
  'update:modelValue': [value: AllocAutoConfigRow[]];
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
