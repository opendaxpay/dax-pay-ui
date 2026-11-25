/** 门店下拉选项(后端门店下拉结果裁剪) */
export interface StoreOptionItem {
  /** 所属商户号 */
  mchNo?: string;
  /** 状态: enable/disabled */
  status?: string;
  /** 门店名称 */
  storeName?: string;
  /** 门店号 */
  storeNo: string;
}

/** 门店下拉查询参数 */
export interface StoreOptionQuery {
  /** 是否包含停用门店, 默认 false(表单安全); 查询场景显式传 true */
  includeDisabled?: boolean;
  /** 关键字: 门店名称模糊匹配 */
  keyword?: string;
  /** 返回条数上限, 默认 20 */
  limit?: number;
  /** 归属商户过滤: 空=跨商户搜索 */
  mchNo?: string;
  /** 门店号精确匹配(用于外部值回显解析) */
  storeNo?: string;
}

/**
 * 门店下拉数据加载器
 *
 * 由各端注入(运营端/商户端接口路径与权限口径不同), 共享组件只负责交互与展示。
 */
export type StoreOptionLoader = (query: StoreOptionQuery) => Promise<{ records: StoreOptionItem[]; total?: number }>;
