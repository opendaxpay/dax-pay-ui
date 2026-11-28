import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';
import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';
import type { AllocOrderResult } from '#/api/payment/order/alloc-order.api';
import type { OrderGoodsItem } from '#/api/payment/order/normal-order.api';
import type { PayTradeResult } from '#/api/payment/order/pay-trade.api';
import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';
import type { PayCallbackRecordResult } from '#/api/payment/record/callback-record.api';
import type { FundFlowResult } from '#/api/payment/record/fund-flow.api';

export type {
  PayDetailSection,
  PayOrderDetailResult,
  RefundOrderDetailResult,
  RefundRelatedOrder,
} from '#/api/payment/order/order-detail.api';

/**
 * 支付 / 退款详情页视图模型与聚合结果
 *
 * 后端聚合接口按「普通单/网关单 + 资金交易」分组下发, 页面子组件按本视图消费:
 * 主页面把 order(普通/网关二选一) 与 trade 字段归一为一份扁平视图, 避免每个 Tab
 * 各自做空判与二选一。
 */

/** 支付详情视图(订单为锚, 资金交易内联) */
export interface PayOrderView {
  // ===== 订单(容器) =====
  id?: null | string;
  appId?: string;
  appName?: string;
  orderNo?: string;
  bizOrderNo?: string;
  gatewayType?: string;
  source?: string;
  title?: string;
  description?: string;
  status?: string;
  notifyUrl?: string;
  returnUrl?: string;
  attach?: string;
  expiredTime?: string;
  amount?: number;
  channel?: string;
  method?: string;
  product?: string;
  capability?: string;
  provider?: string;
  limitPay?: string;
  clientEnv?: string;
  device?: string;
  payTime?: string;
  closeTime?: string;
  channelMchNo?: string;
  channelAppId?: string;
  clientIp?: string;
  terminalNo?: string;
  outTerminalNo?: string;
  storeNo?: string;
  qrCode?: string;
  /** 订单商品明细(下单时快照, 仅详情接口下发) */
  goodsDetail?: OrderGoodsItem[];
  buyerId?: string;
  openid?: string;
  authCode?: string;
  tradeProduct?: string;
  tradeWay?: string;
  bankType?: string;
  promotionType?: string;
  transOrderNo?: string;
  relationOrderNo?: string;
  payBody?: string;
  payBodyType?: string;
  extraParam?: string;
  errorMsg?: string;
  createTime?: null | string;

  // ===== 资金交易归一字段 =====
  /** 交易形态(normal/gateway) */
  tradeType?: string;
  tradeNo?: string;
  outOrderNo?: string;
  fundStatus?: string;
  postedAmount?: number;
  refundableBalance?: number;
  allocStatus?: string;
  /** 资金交易原对象(同步等动作需要交易主键) */
  trade?: PayTradeResult;

  // ===== 关联资源(后端按权限裁剪) =====
  refunds?: RefundOrderResult[];
  allocs?: AllocOrderResult[];
  fundFlows?: FundFlowResult[];
  callbacks?: PayCallbackRecordResult[];
  notices?: MchNoticeTaskResult[];
  abnormalOrders?: AbnormalOrderResult[];
  /** 当前用户可见区块(trade/refund/alloc/fundFlow/callback/notice/abnormal) */
  permittedSections: string[];
}

/** 退款详情视图(退款单 + 原支付摘要归一) */
export interface RefundOrderView extends RefundOrderResult {
  /** 原支付订单主键(回跳支付详情) */
  orderId?: string;
  /** 原支付平台业务单号 */
  payOrderNo?: string;
  /** 原支付业务状态 */
  payStatus?: string;
  /** 原支付交易形态(normal/gateway) */
  payTradeType?: string;
  /** 原支付成功时间 */
  payTime?: string;
  /** 原支付方式 */
  payMethod?: string;
  /** 原支付产品 */
  payProduct?: string;
  /** 原支付当前可退余额(分) */
  refundableBalance?: number;
  /** 原支付参数体(来自原资金交易) */
  payBody?: string;
  /** 原支付参数体类型 */
  payBodyType?: string;
  callbacks?: PayCallbackRecordResult[];
  notices?: MchNoticeTaskResult[];
  /** 当前用户可见区块(trade/callback/notice) */
  permittedSections: string[];
}

/** 页签字段网格项(值为空的项不渲染, 分组内全部为空则整组不渲染) */
export interface DetailField {
  label: string;
  /** 编号/时间/金额等使用等宽字体 */
  mono?: boolean;
  /** 展示值 */
  value?: string;
  /** 是否独占整行(描述/通知地址等长文本) */
  wide?: boolean;
}

/**
 * 生命周期步骤节点(支付/退款详情步骤条共用)
 *
 * 第二行只放一项: 已完成显示 time, 未完成显示 idle(事实说明), 都没有则不渲染;
 * 不把时间与说明并排, 避免步骤条每步宽度有限时被截断。
 */
export interface LifecycleStep {
  /** 已完成(绿底白勾) */
  done: boolean;
  /** 失败(红底白叉, 仅未完成节点有效) */
  error?: boolean;
  /** 终止(如支付关闭/超时: 灰色实心圆 + 横线, 表示流程在此终止, 与「失败」和「待发生」区分) */
  closed?: boolean;
  /** 不适用(如未配通知地址的通知、无回调的同步确认): 虚线圆 + 弱化展示, 与「待发生」区分 */
  na?: boolean;
  /** 未发生/未完成时的事实说明(如「未配置」「退款中」) */
  idle?: string;
  name: string;
  /** 已发生时间 */
  time?: string;
  /** 副行补充项(如支付成功节点上的退款状态), 渲染在时间之后 */
  notes?: LifecycleNote[];
}

/** 生命周期步骤副行的补充项(时间之后, 语义色文字, 可点击下钻) */
export interface LifecycleNote {
  /** 文案 */
  text: string;
  /** 语义色: danger-异常/失败, info-进行中, warning-部分完成, muted-中性说明 */
  tone?: 'danger' | 'info' | 'muted' | 'warning';
  /** 点击跳转的 Tab 标识 */
  tab?: string;
}
