/**
 * 详情展示组件共用的字段类型
 */

/** 描述网格项(标签 + 值) */
export interface DescItem {
  /** 标签 */
  label: string;
  /** 展示值(编码/单号类字段由调用方传入原始值) */
  value?: string;
  /** 是否等宽字体展示(单号/编码) */
  mono?: boolean;
  /** 占用的列数(1-3, 默认 1) */
  span?: number;
  /** 值右侧渲染复制入口(单号/编码类字段, 复制成功提示由组件统一处理) */
  copyable?: boolean;
}
