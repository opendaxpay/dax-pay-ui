/** 用户下拉选项(后端用户下拉结果) */
export interface UserOptionItem {
  /** 登录账号 */
  account: string;
  /** 身份域编码(admin运营/agent代理/merchant商户) */
  clientCode: string;
  /** 用户ID */
  id: string;
  /** 用户名称 */
  name: string;
  /** 状态: normal=正常, lock=锁定, ban=封禁 */
  status: string;
}

/** 用户下拉分页结果 */
export interface UserOptionPage {
  /** 当前返回的选项(最多 limit 条) */
  records: UserOptionItem[];
  /** 匹配总数 */
  total: number;
}

/** 用户下拉查询参数 */
export interface UserOptionQuery {
  /** 身份域过滤: 空=全部, 其他=等值(admin/agent/merchant) */
  clientCode?: string;
  /**
   * 精确回填的用户ID, 逗号分隔
   *
   * 非空时后端忽略其余参数, 直接按ID返回(不分页, 不按身份域与状态过滤)。
   * 传逗号分隔串而非数组: 本仓请求客户端未配置数组参数序列化, 数组会被序列化成 `ids[]=`(后端无法绑定),
   * 各端 loader 原样透传即可。
   */
  ids?: string;
  /** 是否包含锁定/封禁用户 */
  includeDisabled?: boolean;
  /** 关键字: 用户名称/登录账号 */
  keyword?: string;
  /** 返回条数上限, 默认 20 */
  limit?: number;
}

/**
 * 用户下拉数据加载器
 *
 * 由各端注入(运营端接口路径与权限口径), 共享组件只负责交互与展示。
 */
export type UserOptionLoader = (query: UserOptionQuery) => Promise<UserOptionPage>;
