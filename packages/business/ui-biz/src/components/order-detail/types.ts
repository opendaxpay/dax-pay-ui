/**
 * 订单详情展示组件共用的类型与字段契约
 *
 * 组件只消费这里的展示结构, 业务码值/文案由调用方(运营端/商户端的页面或 composable)预先转换,
 * 避免展示层反向依赖某一端的 API 返回结构与 i18n key。
 */

/** 描述网格项(标签 + 值) */
export interface DescItem {
  /** 值右侧渲染复制入口(单号/编码类字段, 复制成功提示由组件统一处理) */
  copyable?: boolean;
  /** 标签 */
  label: string;
  /** 是否等宽字体展示(单号/编码) */
  mono?: boolean;
  /** 占用的列数(1-3, 默认 1) */
  span?: number;
  /** 展示值(编码/单号类字段由调用方传入原始值) */
  value?: string;
  /** 整行展示(等价于 span=列数, 兼容旧调用方) */
  wide?: boolean;
}

/** 头部状态标签 */
export interface StatusTag {
  /** 标签颜色(a-tag color; 首项按此色映射为状态圆点) */
  color: string;
  /** 标签文案 */
  text: string;
}

/** 头部要素行 meta 项 */
export interface MetaItem {
  /** 标签 */
  label: string;
  /** 是否等宽字体展示 */
  mono?: boolean;
  /** 值 */
  value?: string;
}

/** 头部操作项 */
export interface HeaderAction {
  /** 危险操作(红色) */
  danger?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
  /** 操作标识 */
  key: string;
  /** 按钮文案 */
  label: string;
}

/** 生命周期步骤副行的补充项(时间之后, 语义色文字, 可点击下钻) */
export interface DetailStepNote {
  /** 点击跳转的 Tab 标识 */
  tab?: string;
  /** 文案 */
  text: string;
  /** 语义色: danger-异常/失败, info-进行中, warning-部分完成, muted-中性说明 */
  tone?: 'danger' | 'info' | 'muted' | 'warning';
}

/** 生命周期步骤 */
export interface DetailStep {
  /** 是否终止节点(如支付关闭/超时: 灰色实心圆 + 横线, 表示流程在此终止, 与「失败」和「待发生」区分) */
  closed?: boolean;
  /** 是否已完成 */
  done?: boolean;
  /** 是否失败节点(如支付失败: 节点红色叉号, 不按普通已完成/未发生展示) */
  error?: boolean;
  /** 步骤标识 */
  key: string;
  /** 是否不适用(如未配通知地址的通知、无回调的同步确认: 虚线圆 + 弱化展示, 与「待发生」区分) */
  na?: boolean;
  /** 步骤名 */
  name: string;
  /** 副行补充项(如支付成功节点上的退款状态), 渲染在时间之后 */
  notes?: DetailStepNote[];
  /** 未发生时第二行的事实说明(如「未配置」「等待回调」; 为空则不渲染第二行) */
  pendingText?: string;
  /** 发生时间(为空表示未发生) */
  time?: null | string;
}

/** 左栏键值行 */
export interface RailRow {
  /** 警示色展示(如退款金额) */
  danger?: boolean;
  /** 行标识 */
  key: string;
  /** 标签 */
  label: string;
  /** 可点击(点击通过 select 事件交回调用方) */
  link?: boolean;
  /** 是否等宽字体展示(金额/编号) */
  mono?: boolean;
  /** 值后的小字备注 */
  note?: string;
  /** 强调展示(如可退余额) */
  strong?: boolean;
  /** 展示值(为空的行不渲染) */
  value?: string;
}

/** 最近动态事件 */
export interface TimelineEvent {
  /** 时间线圆点颜色 */
  color?: string;
  /** 事件标识 */
  key: string;
  /** 链接文案(为空时由调用方传入的默认链接文案兜底) */
  linkText?: string;
  /** 退款单ID(点击跳转退款详情) */
  refundId?: string;
  /** 补充说明 */
  sub?: string;
  /** 点击跳转的 Tab 标识 */
  tab?: string;
  /** 发生时间 */
  time: string;
  /** 事件描述 */
  title: string;
}
