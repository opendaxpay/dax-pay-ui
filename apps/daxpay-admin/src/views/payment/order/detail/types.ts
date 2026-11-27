export type {
  PayDetailSection,
  PayOrderDetailResult,
  RefundOrderDetailResult,
  RefundRelatedOrder,
} from '#/api/payment/order/order-detail.api';

/**
 * 支付 / 退款详情页组件间共用的展示类型与聚合结果类型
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
}

/** 头部状态标签 */
export interface StatusTag {
  /** 标签文案 */
  text: string;
  /** 标签颜色(a-tag color; 首项按此色映射为状态圆点) */
  color: string;
}

/** 头部要素行 meta 项 */
export interface MetaItem {
  /** 标签 */
  label: string;
  /** 值 */
  value?: string;
  /** 是否等宽字体展示 */
  mono?: boolean;
}

/** 头部操作项 */
export interface HeaderAction {
  /** 操作标识 */
  key: string;
  /** 按钮文案 */
  label: string;
  /** 危险操作(红色) */
  danger?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
}

/** 生命周期步骤副行的补充项(时间之后, 语义色文字, 可点击下钻) */
export interface DetailStepNote {
  /** 文案 */
  text: string;
  /** 语义色: danger-异常/失败, info-进行中, warning-部分完成, muted-中性说明 */
  tone?: 'danger' | 'info' | 'muted' | 'warning';
  /** 点击跳转的 Tab 标识 */
  tab?: string;
}

/** 生命周期步骤 */
export interface DetailStep {
  /** 步骤标识 */
  key: string;
  /** 步骤名 */
  name: string;
  /** 发生时间(为空表示未发生) */
  time?: null | string;
  /** 是否已完成 */
  done?: boolean;
  /** 是否失败节点(如支付失败: 节点红色叉号, 不按普通已完成/未发生展示) */
  error?: boolean;
  /** 是否终止节点(如支付关闭/超时: 灰色实心圆 + 横线, 表示流程在此终止, 与「失败」和「待发生」区分) */
  closed?: boolean;
  /** 是否不适用(如未配通知地址的通知、无回调的同步确认: 虚线圆 + 弱化展示, 与「待发生」区分) */
  na?: boolean;
  /** 未发生时第二行的事实说明(如「未配置」「等待回调」; 为空则不渲染第二行) */
  pendingText?: string;
  /** 副行补充项(如支付成功节点上的退款状态), 渲染在时间之后 */
  notes?: DetailStepNote[];
}

/** 左栏键值行 */
export interface RailRow {
  /** 行标识 */
  key: string;
  /** 标签 */
  label: string;
  /** 展示值(为空的行不渲染) */
  value?: string;
  /** 是否等宽字体展示(金额/编号) */
  mono?: boolean;
  /** 值后的小字备注 */
  note?: string;
  /** 强调展示(如可退余额) */
  strong?: boolean;
  /** 警示色展示(如退款金额) */
  danger?: boolean;
  /** 可点击(点击通过 select 事件交回调用方) */
  link?: boolean;
}

/** 最近动态事件 */
export interface TimelineEvent {
  /** 事件标识 */
  key: string;
  /** 发生时间 */
  time: string;
  /** 事件描述 */
  title: string;
  /** 补充说明 */
  sub?: string;
  /** 时间线圆点颜色 */
  color?: string;
  /** 点击跳转的 Tab 标识 */
  tab?: string;
  /** 退款单ID(点击跳转退款详情) */
  refundId?: string;
  /** 链接文案 */
  linkText?: string;
}
