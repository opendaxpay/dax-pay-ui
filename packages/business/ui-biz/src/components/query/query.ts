export const NUMBER = 'number';
export const STRING = 'string';
export const BOOLEAN = 'boolean';
export const DATE = 'date';
export const TIME = 'time';
export const DATE_TIME = 'date_time';
export const LIST = 'list';
export const APP = 'app';
export const MERCHANT = 'merchant';
export const STORE = 'store';
export const USER = 'user';
export const DATE_RANGE = 'date_range';
export const DATE_TIME_RANGE = 'date_time_range';
export const NUMBER_RANGE = 'number_range';

export type QueryFieldType =
  | 'app'
  | 'boolean'
  | 'date'
  | 'date_range'
  | 'date_time'
  | 'date_time_range'
  | 'list'
  | 'merchant'
  | 'number'
  | 'number_range'
  | 'store'
  | 'string'
  | 'time'
  | 'user';

export interface SelectOption {
  label: string;
  value: boolean | number | string;
}

export interface QueryField {
  /** 应用选择器: 是否包含停用应用(默认 true, 查询场景) */
  appIncludeDisabled?: boolean;
  /** 应用选择器: 归属商户过滤(运营端必传, 商户端不传) */
  appMchNo?: string;
  /** 上下文作用域锁定时禁用(仍回显锁定值, 不从字段数组删除) */
  disabled?: boolean;
  endField?: string;
  field?: string;
  format?: null | string;
  md?: number;
  /** 商户选择器: 额外静态选项(如「未绑定商户」哨兵) */
  merchantExtraOptions?: Array<{ label: string; value: string }>;
  /** 商户选择器: 是否包含停用商户(默认 true, 查询场景) */
  merchantIncludeDisabled?: boolean;
  name?: string;
  placeholder?: [string, string] | string;
  precision?: number;
  selectList?: null | SelectOption[];
  /** 范围选择器是否显示预设快捷范围(默认开启, 传 false 关闭; 仅 date_range / date_time_range 类型生效) */
  shortcuts?: boolean;
  startField?: string;
  /** 门店选择器: 是否包含停用门店(默认 true, 查询场景) */
  storeIncludeDisabled?: boolean;
  /** 门店选择器: 归属商户过滤(空=跨商户搜索) */
  storeMchNo?: string;
  type?: QueryFieldType;
  /** 用户选择器: 身份域过滤(admin/agent/merchant, 不传=全部) */
  userClientCode?: string;
  /** 用户选择器: 是否包含锁定/封禁用户(默认 true, 查询场景) */
  userIncludeDisabled?: boolean;
}
