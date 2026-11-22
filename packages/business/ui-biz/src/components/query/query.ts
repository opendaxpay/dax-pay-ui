export const NUMBER = 'number';
export const STRING = 'string';
export const BOOLEAN = 'boolean';
export const DATE = 'date';
export const TIME = 'time';
export const DATE_TIME = 'date_time';
export const LIST = 'list';
export const MERCHANT = 'merchant';
export const DATE_RANGE = 'date_range';
export const DATE_TIME_RANGE = 'date_time_range';
export const NUMBER_RANGE = 'number_range';

export type QueryFieldType =
  | 'boolean'
  | 'date'
  | 'date_range'
  | 'date_time'
  | 'date_time_range'
  | 'list'
  | 'merchant'
  | 'number'
  | 'number_range'
  | 'string'
  | 'time';

export interface SelectOption {
  label: string;
  value: boolean | number | string;
}

export interface QueryField {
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
  type?: QueryFieldType;
}
