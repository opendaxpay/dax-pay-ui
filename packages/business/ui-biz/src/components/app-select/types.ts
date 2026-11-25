/** 应用下拉选项(后端应用下拉结果裁剪) */
export interface AppOptionItem {
  /** 应用号 */
  appId: string;
  /** 应用名称 */
  appName?: string;
  /** 是否默认应用 */
  defaultApp?: boolean;
  /** 所属商户号(运营端跨商户搜索时用于区分) */
  mchNo?: string;
  /** 状态: enable/disabled */
  status?: string;
}

/** 应用下拉查询参数 */
export interface AppOptionQuery {
  /** 是否包含停用应用, 默认 false(表单安全); 查询场景显式传 true */
  includeDisabled?: boolean;
  /** 关键字: 应用号/应用名称模糊匹配 */
  keyword?: string;
  /** 返回条数上限, 默认 20 */
  limit?: number;
  /** 归属商户过滤(商户端不传, 由后端上下文强制) */
  mchNo?: string;
}

/** 应用下拉数据加载器(由各端注入接口路径与权限口径) */
export type AppOptionLoader = (query: AppOptionQuery) => Promise<{ records: AppOptionItem[]; total?: number }>;
