/** 分账组下拉选项(后端 options 端点裁剪) */
export interface AllocGroupOptionItem {
  /** 是否默认组 */
  defaultGroup?: boolean;
  /** 分账组号 */
  groupNo?: string;
  /** 主键 */
  id?: string;
  /** 分账组名称 */
  name?: string;
}

/** 分账组下拉查询参数(按通道商户定位分组, 只能同通道商户内选组) */
export interface AllocGroupOptionQuery {
  /** 通道商户号 */
  channelMchNo?: string;
  /** 关键字: 分账组名称/组号模糊匹配 */
  keyword?: string;
  /** 返回条数上限(后端 options 端点不分页, 仅用于前端提示) */
  limit?: number;
}

/**
 * 分账组下拉数据加载器
 *
 * 由各端注入(运营端/商户端接口路径不同), 共享组件只负责交互与展示。
 */
export type AllocGroupOptionLoader = (
  query: AllocGroupOptionQuery,
) => Promise<{ records: AllocGroupOptionItem[]; total?: number }>;
