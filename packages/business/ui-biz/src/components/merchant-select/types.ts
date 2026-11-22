/** 商户下拉选项(后端 MerchantOptionResult) */
export interface MerchantOptionItem {
  /** 商户名称(全称) */
  mchName: string;
  /** 商户号 */
  mchNo: string;
  /** 商户简称 */
  mchShortName?: string;
  /** 状态: enable/disabled */
  status: string;
}

/** 商户下拉分页结果 */
export interface MerchantOptionPage {
  /** 当前返回的选项(最多 limit 条) */
  records: MerchantOptionItem[];
  /** 匹配总数 */
  total: number;
}

/** 商户下拉查询参数 */
export interface MerchantOptionQuery {
  /** 是否包含停用商户 */
  includeDisabled?: boolean;
  /** 关键字: 商户号/名称/简称 */
  keyword?: string;
  /** 返回条数上限, 默认 20 */
  limit?: number;
}

/**
 * 商户下拉数据加载器
 *
 * 由各端注入(接口路径与权限口径不同), 共享组件只负责交互与展示。
 */
export type MerchantOptionLoader = (query: MerchantOptionQuery) => Promise<MerchantOptionPage>;
