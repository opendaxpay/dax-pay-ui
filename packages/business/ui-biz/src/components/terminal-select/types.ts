/** 终端下拉选项(后端终端下拉结果裁剪) */
export interface TerminalOptionItem {
  /** 是否门店默认终端 */
  defaultTerminal?: boolean;
  /** 是否启用 */
  enable?: boolean;
  /** 主键(门店默认终端等以主键提交的场景使用) */
  id?: string;
  /** 归属商户名称 */
  mchName?: string;
  /** 归属商户号 */
  mchNo?: string;
  /** 终端名称 */
  name?: string;
  /** 归属门店名称 */
  storeName?: string;
  /** 归属门店号(空=未分配门店) */
  storeNo?: string;
  /** 终端号(全平台唯一) */
  terminalNo: string;
}

/** 终端下拉查询参数 */
export interface TerminalOptionQuery {
  /** 是否包含停用终端, 默认 false(表单安全); 设默认终端等场景显式传 true */
  includeDisabled?: boolean;
  /** 关键字: 终端号/终端名称模糊匹配 */
  keyword?: string;
  /** 返回条数上限, 默认 20 */
  limit?: number;
  /** 归属商户过滤 */
  mchNo?: string;
  /** 归属门店过滤 */
  storeNo?: string;
  /** 仅查未分配门店(true=store_no 为空) */
  storeUnassigned?: boolean;
}

/**
 * 终端下拉数据加载器
 *
 * 由各端注入接口路径与权限口径(运营端/商户端权限码不同)。
 */
export type TerminalOptionLoader = (
  query: TerminalOptionQuery,
) => Promise<{ records: TerminalOptionItem[]; total?: number }>;
